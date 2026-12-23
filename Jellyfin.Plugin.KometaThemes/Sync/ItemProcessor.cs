using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Plugin.KometaThemes.AnimeThemes;
using Jellyfin.Plugin.KometaThemes.Api;
using Jellyfin.Plugin.KometaThemes.Configuration;
using Jellyfin.Plugin.KometaThemes.Library;
using Jellyfin.Plugin.KometaThemes.Models;
using Jellyfin.Plugin.KometaThemes.Resolving;
using Jellyfin.Plugin.KometaThemes.Themes;
using MediaBrowser.Controller.Entities;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.KometaThemes.Sync;

/// <summary>
/// Result of one season.
/// </summary>
/// <param name="SeasonNumber">Season number.</param>
/// <param name="Resolution">How the season was resolved.</param>
/// <param name="Result">What changed in its folder, or null when nothing was attempted.</param>
public sealed record SeasonReport(int SeasonNumber, Resolution Resolution, FolderResult? Result);

/// <summary>
/// Result of processing one series or movie.
/// </summary>
/// <param name="Resolution">How the item was resolved.</param>
/// <param name="Root">What changed in its own folder.</param>
/// <param name="Seasons">Per-season results.</param>
/// <param name="Note">Why nothing could be written, if so.</param>
public sealed record ItemReport(Resolution Resolution, FolderResult? Root, IReadOnlyList<SeasonReport> Seasons, string? Note)
{
    /// <summary>Gets files downloaded in all folders.</summary>
    public int Downloaded => (Root?.Downloaded ?? 0) + Seasons.Sum(s => s.Result?.Downloaded ?? 0);

    /// <summary>Gets files removed in all folders.</summary>
    public int Deleted => (Root?.Deleted ?? 0) + Seasons.Sum(s => s.Result?.Deleted ?? 0);

    /// <summary>Gets files renamed in all folders.</summary>
    public int Renamed => (Root?.Renamed ?? 0) + Seasons.Sum(s => s.Result?.Renamed ?? 0);

    /// <summary>Gets files that failed in all folders.</summary>
    public int Failed => (Root?.Failed ?? 0) + Seasons.Sum(s => s.Result?.Failed ?? 0);

    /// <summary>Gets a value indicating whether animethemes.moe did not answer for some of its folders, which were left as they are.</summary>
    public bool Unavailable => Resolution.State == MatchState.Unavailable || Seasons.Any(s => s.Resolution.State == MatchState.Unavailable);

    /// <summary>Gets a value indicating whether the owner added songs of their own, from YouTube.</summary>
    public bool HasImports { get; init; }

    /// <summary>
    /// Gets a value indicating whether the owner has something to do: files that failed, or no entry on
    /// animethemes.moe and no song added in its place.
    /// </summary>
    public bool NeedsAttention => Failed > 0 || (Resolution.State == MatchState.NotFound && !HasImports);

    /// <summary>Gets every error message.</summary>
    public IEnumerable<string> Errors => (Root?.Errors ?? []).Concat(Seasons.SelectMany(s => s.Result?.Errors ?? []));
}

/// <summary>
/// Brings one series or movie up to date: its own folder and, for a series, every season folder.
/// </summary>
public sealed class ItemProcessor
{
    private readonly AnimeThemesClient _client;
    private readonly FolderStateStore _store;
    private readonly ItemTargetFinder _targets;
    private readonly AnimeResolver _resolver;
    private readonly SeasonResolver _seasons;
    private readonly ThemeInstaller _installer;
    private readonly ItemRefresher _refresher;
    private readonly FailedItemsStore _problems;
    private readonly ActivityLog _activity;
    private readonly LibraryIndex _index;
    private readonly ILogger<ItemProcessor> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="ItemProcessor"/> class.
    /// </summary>
    /// <param name="client">animethemes.moe client.</param>
    /// <param name="store">State file store.</param>
    /// <param name="targets">Target finder.</param>
    /// <param name="resolver">Anime resolver.</param>
    /// <param name="seasons">Season resolver.</param>
    /// <param name="installer">Theme installer.</param>
    /// <param name="refresher">Item refresher.</param>
    /// <param name="problems">Problem store.</param>
    /// <param name="activity">Activity list.</param>
    /// <param name="index">Library summary index.</param>
    /// <param name="logger">Logger.</param>
    public ItemProcessor(
        AnimeThemesClient client,
        FolderStateStore store,
        ItemTargetFinder targets,
        AnimeResolver resolver,
        SeasonResolver seasons,
        ThemeInstaller installer,
        ItemRefresher refresher,
        FailedItemsStore problems,
        ActivityLog activity,
        LibraryIndex index,
        ILogger<ItemProcessor> logger)
    {
        _client = client;
        _store = store;
        _targets = targets;
        _resolver = resolver;
        _seasons = seasons;
        _installer = installer;
        _refresher = refresher;
        _problems = problems;
        _activity = activity;
        _index = index;
        _logger = logger;
    }

    /// <summary>
    /// Resolves and processes one item.
    /// </summary>
    /// <param name="owner">Series or movie.</param>
    /// <param name="config">Settings.</param>
    /// <param name="redownload">Whether to download every wanted file again.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The report.</returns>
    public async Task<ItemReport> ProcessAsync(BaseItem owner, PluginConfiguration config, bool redownload, CancellationToken cancellationToken)
    {
        var resolutions = await _resolver.ResolveAsync([owner], config, cancellationToken).ConfigureAwait(false);
        return await ProcessAsync(owner, resolutions[owner.Id], config, redownload, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// Processes one item with fresh answers: its IDs and titles, its franchise and the songs of every
    /// entry its folders hold are asked again, so what animethemes.moe added today is seen today.
    /// </summary>
    /// <param name="owner">Series or movie.</param>
    /// <param name="config">Settings.</param>
    /// <param name="redownload">Whether to download every wanted file again.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The report.</returns>
    /// <exception cref="System.Net.Http.HttpRequestException">animethemes.moe does not answer; nothing was forgotten or changed.</exception>
    public async Task<ItemReport> RefreshAsync(BaseItem owner, PluginConfiguration config, bool redownload, CancellationToken cancellationToken)
    {
        // First of all: forgetting what is known during an outage would leave the page with nothing.
        await _client.PingAsync(cancellationToken).ConfigureAwait(false);

        _resolver.Forget(owner);
        var targets = _targets.For(owner);
        var entries = new HashSet<int>();
        foreach (var folder in targets.Seasons.Select(s => s.Folder).Append(targets.Root).OfType<ThemeFolder>())
        {
            entries.UnionWith((await _store.PeekAsync(folder.Folder, cancellationToken).ConfigureAwait(false)).AnimeIds);
        }

        var resolution = (await _resolver.ResolveAsync([owner], config, cancellationToken).ConfigureAwait(false))[owner.Id];
        if (resolution.State == MatchState.Matched)
        {
            var root = resolution.Animes[0];
            entries.Add(root.Id);
            _seasons.Forget(root, root.GetExternalId(Sites.AniList));
        }

        _resolver.ForgetAnime(entries);
        return await ProcessAsync(owner, config, redownload, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// Processes one item that is already resolved.
    /// </summary>
    /// <param name="owner">Series or movie.</param>
    /// <param name="resolution">Its resolution.</param>
    /// <param name="config">Settings.</param>
    /// <param name="redownload">Whether to download every wanted file again.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The report.</returns>
    public async Task<ItemReport> ProcessAsync(BaseItem owner, Resolution resolution, PluginConfiguration config, bool redownload, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(owner);
        ArgumentNullException.ThrowIfNull(resolution);
        ArgumentNullException.ThrowIfNull(config);

        try
        {
            return await ProcessCoreAsync(owner, resolution, config, redownload, cancellationToken).ConfigureAwait(false);
        }
        finally
        {
            _index.Invalidate(owner.Id);
        }
    }

    private async Task<ItemReport> ProcessCoreAsync(BaseItem owner, Resolution resolution, PluginConfiguration config, bool redownload, CancellationToken cancellationToken)
    {
        switch (resolution.State)
        {
            case MatchState.Unavailable:
                // Transient: change nothing on disk and record nothing; the next check tries again.
                return new ItemReport(resolution, null, [], resolution.Method);
            case MatchState.NotFound:
            case MatchState.Inherit:
                var first = _problems.Get(owner.Id) == null;
                var imports = await HasImportsAsync(owner, cancellationToken).ConfigureAwait(false);
                _problems.Record(owner, ProblemKind.Unresolved, resolution.Method);
                if (first && !imports)
                {
                    _activity.Add(ActivityKind.NotFound, owner.Id, owner.Name, "No match on animethemes.moe. Find it by hand from its page.");
                }

                var chosen = await ProcessChosenSeasonsAsync(owner, resolution, config, redownload, cancellationToken).ConfigureAwait(false);
                return chosen with { HasImports = imports };
        }

        var targets = _targets.For(owner);
        var plan = targets.AllSeasons.Count > 0
            ? await _seasons.ResolveAsync(owner, resolution, targets.AllSeasons, config, cancellationToken).ConfigureAwait(false)
            : new SeasonPlan(resolution, new Dictionary<Guid, Resolution>(), []);

        if (plan.Incomplete)
        {
            var waiting = targets.Seasons.Select(s => new SeasonReport(s.Info.Number, plan.Seasons.GetValueOrDefault(s.Season.Id) ?? Resolution.Without(MatchState.Unavailable, "animethemes.moe could not be reached"), null)).ToList();
            return new ItemReport(Resolution.Without(MatchState.Unavailable, "animethemes.moe could not be reached"), null, waiting, "animethemes.moe could not be reached");
        }

        FolderResult? root = null;
        if (targets.Root != null)
        {
            root = await _installer.ApplyAsync(targets.Root, plan.Root.Animes, plan.Root.Window, config, redownload, cancellationToken).ConfigureAwait(false);
        }

        var seasonReports = new List<SeasonReport>();
        foreach (var season in targets.Seasons)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var seasonResolution = plan.Seasons.GetValueOrDefault(season.Season.Id)
                ?? Resolution.Without(MatchState.Inherit, "plays the series themes");
            if (seasonResolution.State == MatchState.Unavailable)
            {
                seasonReports.Add(new SeasonReport(season.Info.Number, seasonResolution, null));
                continue;
            }

            // A season without its own entry holds no theme files: Jellyfin plays the series themes
            // there. Applying an empty list also clears what an earlier match put in the folder.
            var animes = seasonResolution.State == MatchState.Matched ? seasonResolution.Animes : [];
            var result = await _installer.ApplyAsync(season.Folder, animes, seasonResolution.Window, config, redownload, cancellationToken).ConfigureAwait(false);
            seasonReports.Add(new SeasonReport(season.Info.Number, seasonResolution, result));
            if (result.Changed)
            {
                await _refresher.RefreshAsync(season.Season, cancellationToken).ConfigureAwait(false);
            }
        }

        if (root?.Changed == true)
        {
            await _refresher.RefreshAsync(owner, cancellationToken).ConfigureAwait(false);
        }

        var report = new ItemReport(resolution, root, seasonReports, targets.Note);
        Record(owner, report);
        return report;
    }

    /// <summary>
    /// Processes one item after the owner removed the match they had chosen for one of its folders. When
    /// nothing takes its place, the themes of that match go too: they were of the wrong anime.
    /// </summary>
    /// <param name="owner">Series or movie.</param>
    /// <param name="itemId">The series, season or movie whose match was removed.</param>
    /// <param name="config">Settings.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The report.</returns>
    public async Task<ItemReport> UnmatchAsync(BaseItem owner, Guid itemId, PluginConfiguration config, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(owner);
        ArgumentNullException.ThrowIfNull(config);

        var resolution = (await _resolver.ResolveAsync([owner], config, cancellationToken).ConfigureAwait(false))[owner.Id];
        if (resolution.State == MatchState.NotFound)
        {
            var targets = _targets.For(owner);
            var folders = targets.Seasons
                .Where(s => (itemId == owner.Id || itemId == s.Season.Id) && config.FindBinding(s.Season.Id) == null)
                .Select(s => ((BaseItem)s.Season, s.Folder))
                .ToList();
            if (itemId == owner.Id && targets.Root != null)
            {
                folders.Add((owner, targets.Root));
            }

            var deleted = 0;
            foreach (var (item, folder) in folders)
            {
                var result = await _installer.ApplyAsync(folder, [], null, config, false, cancellationToken).ConfigureAwait(false);
                deleted += result.Deleted;
                if (result.Changed)
                {
                    await _refresher.RefreshAsync(item, cancellationToken).ConfigureAwait(false);
                }
            }

            if (deleted > 0)
            {
                _activity.Add(ActivityKind.Removed, owner.Id, owner.Name, $"Removed {ActivityLog.Files(deleted)} of the match you took away");
            }
        }

        return await ProcessAsync(owner, resolution, config, false, cancellationToken).ConfigureAwait(false);
    }

    private async Task<bool> HasImportsAsync(BaseItem owner, CancellationToken cancellationToken)
    {
        var targets = _targets.For(owner);
        foreach (var folder in targets.Seasons.Select(s => s.Folder).Append(targets.Root).OfType<ThemeFolder>())
        {
            var state = await _store.PeekAsync(folder.Folder, cancellationToken).ConfigureAwait(false);
            if (state.Records.Any(r => r.Source == ThemeSource.YouTube))
            {
                return true;
            }
        }

        return false;
    }

    /// <summary>
    /// A series without a match: only the seasons the owner matched by hand get themes. The other folders
    /// stay as they are.
    /// </summary>
    private async Task<ItemReport> ProcessChosenSeasonsAsync(BaseItem owner, Resolution resolution, PluginConfiguration config, bool redownload, CancellationToken cancellationToken)
    {
        var reports = new List<SeasonReport>();
        var targets = _targets.For(owner);
        if (targets.Seasons.Any(s => config.FindBinding(s.Season.Id) != null))
        {
            var plan = await _seasons.ResolveAsync(owner, resolution, targets.AllSeasons, config, cancellationToken).ConfigureAwait(false);
            foreach (var season in targets.Seasons)
            {
                if (plan.Seasons.GetValueOrDefault(season.Season.Id) is not { State: MatchState.Matched or MatchState.Unavailable } chosen)
                {
                    continue;
                }

                var result = chosen.State == MatchState.Matched
                    ? await _installer.ApplyAsync(season.Folder, chosen.Animes, chosen.Window, config, redownload, cancellationToken).ConfigureAwait(false)
                    : null;
                reports.Add(new SeasonReport(season.Info.Number, chosen, result));
                if (result?.Changed == true)
                {
                    await _refresher.RefreshAsync(season.Season, cancellationToken).ConfigureAwait(false);
                }
            }
        }

        var report = new ItemReport(resolution, null, reports, resolution.Method);
        if (reports.Count > 0)
        {
            Record(owner, report);
        }

        return report;
    }

    private void Record(BaseItem owner, ItemReport report)
    {
        if (report.Failed > 0)
        {
            var errors = string.Join("; ", report.Errors.Take(3));
            _problems.Record(owner, ProblemKind.DownloadFailed, errors);
            _activity.Add(ActivityKind.Failed, owner.Id, owner.Name, $"{ActivityLog.Files(report.Failed)} could not be downloaded: {errors}");
        }
        else if (!report.Unavailable && report.Resolution.State == MatchState.Matched)
        {
            _problems.Remove(owner.Id);
        }

        if (report.Downloaded > 0)
        {
            var names = (report.Root?.DownloadedNames ?? []).Concat(report.Seasons.SelectMany(s => s.Result?.DownloadedNames ?? [])).Distinct().Take(4).ToList();
            _activity.Add(ActivityKind.Downloaded, owner.Id, owner.Name, $"Downloaded {ActivityLog.Files(report.Downloaded)}: {string.Join(", ", names)}");
        }

        if (report.Renamed > 0)
        {
            _activity.Add(ActivityKind.Renamed, owner.Id, owner.Name, $"Renamed {ActivityLog.Files(report.Renamed)} to match the songs");
        }

        if (report.Deleted > 0)
        {
            _activity.Add(ActivityKind.Removed, owner.Id, owner.Name, $"Removed {ActivityLog.Files(report.Deleted)} no longer needed");
        }

        _logger.LogInformation(
            "{Name}: {Method}; {Downloaded} downloaded, {Renamed} renamed, {Deleted} removed, {Failed} failed",
            owner.Name,
            report.Resolution.Method,
            report.Downloaded,
            report.Renamed,
            report.Deleted,
            report.Failed);
    }
}

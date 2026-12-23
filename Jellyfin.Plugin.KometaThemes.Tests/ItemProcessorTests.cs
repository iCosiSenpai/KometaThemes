using System.Net;
using Jellyfin.Data.Enums;
using Jellyfin.Plugin.KometaThemes.AniList;
using Jellyfin.Plugin.KometaThemes.AnimeThemes;
using Jellyfin.Plugin.KometaThemes.Caching;
using Jellyfin.Plugin.KometaThemes.Configuration;
using Jellyfin.Plugin.KometaThemes.Library;
using Jellyfin.Plugin.KometaThemes.Models;
using Jellyfin.Plugin.KometaThemes.Resolving;
using Jellyfin.Plugin.KometaThemes.Sync;
using Jellyfin.Plugin.KometaThemes.Themes;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Controller.Library;
using MediaBrowser.Model.IO;
using MediaBrowser.Model.MediaInfo;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;

namespace Jellyfin.Plugin.KometaThemes.Tests;

/// <summary>
/// One series from match to files, with the real installer: what the owner's own matches put in a folder
/// and what taking them away leaves there. Skipped when ffmpeg is not installed.
/// </summary>
public sealed class ItemProcessorTests : IDisposable
{
    private readonly TempFolder _temp = TestSupport.TempFolder();
    private readonly PluginConfiguration _config;
    private readonly JsonResolutionCache _cache;
    private readonly FailedItemsStore _problems;
    private readonly ActivityLog _activity;
    private readonly FolderStateStore _store = new(NullLogger<FolderStateStore>.Instance);
    private readonly LibraryIndex _index;
    private readonly ItemProcessor? _processor;
    private readonly Series _series;
    private readonly Season _first;
    private readonly Season _second;

    public ItemProcessorTests()
    {
        var paths = TestSupport.Paths(_temp.Path);
        _cache = new JsonResolutionCache(paths, NullLogger<JsonResolutionCache>.Instance);
        _problems = new FailedItemsStore(paths, NullLogger<FailedItemsStore>.Instance);
        _activity = new ActivityLog(paths, NullLogger<ActivityLog>.Instance);

        var sources = new Mock<IMediaSourceManager>();
        sources.Setup(s => s.GetPathProtocol(It.IsAny<string>())).Returns(MediaProtocol.File);
        BaseItem.MediaSourceManager = sources.Object;

        _series = new Series { Id = Guid.NewGuid(), Name = "Nowhere To Be Found", Path = Folder("Nowhere") };
        _first = new Season { Id = Guid.NewGuid(), Name = "Season 1", IndexNumber = 1, Path = Folder("Nowhere/Season 01") };
        _second = new Season { Id = Guid.NewGuid(), Name = "Season 2", IndexNumber = 2, Path = Folder("Nowhere/Season 02") };

        var library = new Mock<ILibraryManager>();
        library.Setup(l => l.GetItemList(It.IsAny<InternalItemsQuery>()))
            .Returns((InternalItemsQuery query) => query.IncludeItemTypes.Contains(BaseItemKind.Season) ? [_first, _second] : []);
        _index = new LibraryIndex(library.Object, null!, _store, _problems);

        _config = new PluginConfiguration();
        if (ThemeInstallerTests.Ffmpeg == null)
        {
            return;
        }

        (var installer, _config) = ThemeInstallerTests.Build(_temp.Path);
        var client = new AnimeThemesClient(Offline(), new SourceHealth(), NullLogger<AnimeThemesClient>.Instance);
        var resolver = new AnimeResolver(client, _cache, new TitleSearchResolver(client, _cache, NullLogger<TitleSearchResolver>.Instance), NullLogger<AnimeResolver>.Instance);
        _processor = new ItemProcessor(
            client,
            _store,
            new ItemTargetFinder(library.Object),
            resolver,
            new SeasonResolver(client, new AniListClient(Offline(), NullLogger<AniListClient>.Instance), resolver, _cache, NullLogger<SeasonResolver>.Instance),
            installer,
            new ItemRefresher(new Mock<IFileSystem>().Object, NullLogger<ItemRefresher>.Instance),
            _problems,
            _activity,
            _index,
            NullLogger<ItemProcessor>.Instance);

        // animethemes.moe was asked for the title and has nothing; the entries the owner picks are known.
        _cache.SetNegative(TitleSearchResolver.CacheKey(TitleSearchResolver.QueryFor(_series)));
        Know(TestSupport.Anime(700, TestSupport.Theme(71, ThemeType.OP, 1, "Wrong Song"), TestSupport.Theme(72, ThemeType.ED, 1, "Wrong Ending")));
        Know(TestSupport.Anime(800, TestSupport.Theme(81, ThemeType.OP, 1, "Season Song")));
    }

    public void Dispose()
    {
        _index.Dispose();
        _activity.Dispose();
        _problems.Dispose();
        _cache.Dispose();
        _temp.Dispose();
    }

    [Fact]
    public async Task ASeasonMatchedByHand_GetsItsThemes_WhenTheSeriesHasNoMatch()
    {
        if (_processor == null)
        {
            return;
        }

        Match(_second, 800);
        var report = await _processor.ProcessAsync(_series, _config, false, CancellationToken.None);

        Assert.Equal(1, report.Downloaded);
        Assert.Equal(["OP1 - Season Song.mp3"], Songs(_second));
        Assert.Empty(Songs(_series));
        Assert.Empty(Songs(_first));

        // The series itself is still without a match.
        Assert.True(report.NeedsAttention);
        Assert.Equal(ProblemKind.Unresolved, _problems.Get(_series.Id)?.Reason);
    }

    [Fact]
    public async Task RemovingAWrongMatch_RemovesItsSongs_AndNothingElse()
    {
        if (_processor == null)
        {
            return;
        }

        Match(_series, 700);
        Match(_second, 800);
        await _processor.ProcessAsync(_series, _config, false, CancellationToken.None);
        Assert.Equal(["ED1 - Wrong Ending.mp3", "OP1 - Wrong Song.mp3"], Songs(_series));

        await ImportAsync(_series, "OP2 - From YouTube.mp3");
        File.WriteAllText(Path.Combine(_series.Path, "theme-music", "My own.mp3"), "the owner's");

        Unmatch(_series);
        var report = await _processor.UnmatchAsync(_series, _series.Id, _config, CancellationToken.None);

        Assert.Equal(MatchState.NotFound, report.Resolution.State);
        Assert.Equal(["My own.mp3", "OP2 - From YouTube.mp3"], Songs(_series));
        Assert.Equal(["OP1 - Season Song.mp3"], Songs(_second));
        Assert.Contains(_activity.Latest(10), a => a.Kind == ActivityKind.Removed && a.Message == "Removed 2 files of the match you took away");
    }

    [Fact]
    public async Task RemovingTheMatchOfASeason_LeavesTheOtherFoldersAlone()
    {
        if (_processor == null)
        {
            return;
        }

        Match(_first, 700);
        Match(_second, 800);
        await _processor.ProcessAsync(_series, _config, false, CancellationToken.None);

        Unmatch(_second);
        await _processor.UnmatchAsync(_series, _second.Id, _config, CancellationToken.None);

        Assert.Empty(Songs(_second));
        Assert.Equal(2, Songs(_first).Length);
    }

    [Fact]
    public async Task RemovingAMatchDuringAnOutage_LeavesTheFiles()
    {
        if (_processor == null)
        {
            return;
        }

        Match(_series, 700);
        await _processor.ProcessAsync(_series, _config, false, CancellationToken.None);

        // Nobody knows whether another match takes its place.
        _cache.Remove(TitleSearchResolver.CacheKey(TitleSearchResolver.QueryFor(_series)));
        Unmatch(_series);
        var report = await _processor.UnmatchAsync(_series, _series.Id, _config, CancellationToken.None);

        Assert.True(report.Unavailable);
        Assert.Equal(2, Songs(_series).Length);
    }

    [Fact]
    public async Task AnAnimeWithoutAMatch_IsReady_OnceTheOwnerAddedItsSongs()
    {
        if (_processor == null)
        {
            return;
        }

        var before = await _processor.ProcessAsync(_series, _config, false, CancellationToken.None);
        Assert.True(before.NeedsAttention);
        Assert.Equal("attention", (await _index.SummarizeAsync(_series, _config, CancellationToken.None)).Status);

        await ImportAsync(_series, "OP1 - From YouTube.mp3");
        var after = await _processor.ProcessAsync(_series, _config, false, CancellationToken.None);

        Assert.False(after.NeedsAttention);
        var summary = await _index.SummarizeAsync(_series, _config, CancellationToken.None);
        Assert.Equal(("ready", 1), (summary.Status, summary.Openings));

        // It is still looked for: animethemes.moe may add it one day.
        Assert.NotNull(_problems.Get(_series.Id));
    }

    private static IHttpClientFactory Offline()
    {
        var factory = new Mock<IHttpClientFactory>();
        factory.Setup(f => f.CreateClient(It.IsAny<string>())).Returns(() => new HttpClient(new NoAnswer()) { BaseAddress = new Uri("https://example.test/") });
        return factory.Object;
    }

    private static string[] Songs(BaseItem item)
    {
        var folder = Path.Combine(item.Path, "theme-music");
        return Directory.Exists(folder) ? Directory.GetFiles(folder).Select(f => Path.GetFileName(f)).Order(StringComparer.Ordinal).ToArray() : [];
    }

    private string Folder(string relative) => Directory.CreateDirectory(Path.Combine(_temp.Path, relative)).FullName;

    private void Know(Anime anime) => _cache.SetPositive("anime:" + anime.Id, [anime]);

    private void Match(BaseItem item, int animeId)
        => _config.ManualBindings.Add(new ManualBindingEntry { ItemId = item.Id.ToString("D"), AnimeId = animeId });

    private void Unmatch(BaseItem item)
        => _config.ManualBindings.Remove(_config.ManualBindings.Single(b => b.ItemId == item.Id.ToString("D")));

    /// <summary>Adds a song the way a YouTube import records it.</summary>
    private async Task ImportAsync(BaseItem item, string name)
    {
        var folder = Directory.CreateDirectory(Path.Combine(item.Path, "theme-music")).FullName;
        File.WriteAllText(Path.Combine(folder, name), "a song");
        var state = await _store.LoadAsync(item.Path, CancellationToken.None);
        state.Records.Add(new ThemeRecord
        {
            ItemId = item.Id,
            ThemeId = -5,
            Type = ThemeType.OP,
            Sequence = 1,
            Slug = "abcdefghijk",
            Source = ThemeSource.YouTube,
            Title = "From YouTube",
            Directory = "theme-music",
            FileName = name,
        });
        await _store.SaveAsync(item.Path, state, CancellationToken.None);
    }

    private sealed class NoAnswer : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
            => Task.FromResult(new HttpResponseMessage(HttpStatusCode.ServiceUnavailable));
    }
}

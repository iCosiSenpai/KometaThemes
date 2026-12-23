using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Plugin.KometaThemes.Api;
using Jellyfin.Plugin.KometaThemes.Http;
using Jellyfin.Plugin.KometaThemes.Models;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.KometaThemes.AnimeThemes;

/// <summary>
/// Client of the animethemes.moe GraphQL API.
/// </summary>
/// <remarks>
/// <para>
/// Up to 2.1 the plugin read the REST API at <c>api.animethemes.moe</c>, which was switched off in
/// November 2026: every route answers 503. The same data, with the same IDs and the same file links, is
/// served at <c>graphql.animethemes.moe</c>.
/// </para>
/// <para>
/// A request that was not answered in full throws <see cref="HttpRequestException"/>, and an answer
/// without the anime returns nothing, so callers can tell "not on animethemes.moe" from
/// "animethemes.moe is unreachable". An answer that carries errors counts as unanswered even when some
/// of its data arrived: a missing part would otherwise be remembered as an anime without themes, and
/// the files it already has would be removed.
/// </para>
/// </remarks>
public sealed class AnimeThemesClient
{
    /// <summary>Name of the configured HTTP client.</summary>
    public const string HttpClientName = "AnimeThemes";

    /// <summary>GraphQL endpoint.</summary>
    public static readonly Uri Endpoint = new("https://graphql.animethemes.moe/");

    private const string Service = "animethemes.moe";

    /// <summary>
    /// Anime per detail request. Each brings every song and file it has: fifty are about 160 KB and
    /// take two seconds (measured on 2026-12-23).
    /// </summary>
    private const int Batch = 50;

    private const string PingQuery = "query { name: __typename }";

    private const string ExternalSiteQuery =
        "query ($site: ResourceSite!, $ids: [Int!]) { findAnimeByExternalSite(site: $site, id: $ids) {" + AnimeThemesSchema.DetailFields + "} }";

    private const string AnimeQuery =
        "query ($ids: Mixed) { animePagination(first: 100, where: { column: ID, operator: IN, value: $ids }) { data {" + AnimeThemesSchema.DetailFields + "} } }";

    private const string SearchQuery =
        "query ($text: String!) { search(search: $text, first: 15) { anime {" + AnimeThemesSchema.SummaryFields + "} } }";

    private const string SeriesQuery =
        "query ($slug: String!) { series(slug: $slug) { id name slug anime(first: 100) { nodes {" + AnimeThemesSchema.SummaryFields + "} } } }";

    private readonly IHttpClientFactory _clientFactory;
    private readonly SourceHealth _health;
    private readonly ILogger<AnimeThemesClient> _logger;

    /// <summary>
    /// Initializes a new instance of the <see cref="AnimeThemesClient"/> class.
    /// </summary>
    /// <param name="clientFactory">HTTP client factory.</param>
    /// <param name="health">Where the outcome of every request is noted.</param>
    /// <param name="logger">Logger.</param>
    public AnimeThemesClient(IHttpClientFactory clientFactory, SourceHealth health, ILogger<AnimeThemesClient> logger)
    {
        _clientFactory = clientFactory;
        _health = health;
        _logger = logger;
    }

    /// <summary>
    /// Asks for nothing, to find out whether animethemes.moe answers.
    /// </summary>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>A task.</returns>
    /// <exception cref="HttpRequestException">animethemes.moe could not be reached.</exception>
    public async Task PingAsync(CancellationToken cancellationToken)
        => await AskAsync<AnimeThemesSchema.PingData>(PingQuery, new { }, cancellationToken).ConfigureAwait(false);

    /// <summary>
    /// Finds anime by their ID on another site, in batches.
    /// </summary>
    /// <param name="site">Site name, such as <c>AniList</c>.</param>
    /// <param name="ids">IDs on that site.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>An entry for every requested ID; empty when animethemes.moe has none.</returns>
    /// <exception cref="HttpRequestException">animethemes.moe could not be reached.</exception>
    public async Task<Dictionary<string, Anime[]>> FindByExternalIdsAsync(string site, IEnumerable<string> ids, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(site);
        ArgumentNullException.ThrowIfNull(ids);

        var requested = ids
            .Select(id => id?.Trim() ?? string.Empty)
            .Where(id => id.Length > 0)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .ToList();
        var result = requested.ToDictionary(id => id, _ => Array.Empty<Anime>(), StringComparer.OrdinalIgnoreCase);

        // The API stores IDs as positive integers, so anything else cannot match and is not sent.
        var numbers = requested
            .Select(id => (Text: id, Number: int.TryParse(id, NumberStyles.None, CultureInfo.InvariantCulture, out var number) ? number : 0))
            .Where(pair => pair.Number > 0)
            .ToList();
        if (AnimeThemesSchema.SiteName(site) is not { } siteName)
        {
            return result;
        }

        foreach (var batch in numbers.Chunk(Batch))
        {
            AnimeThemesSchema.ExternalSiteData data;
            try
            {
                var variables = new { site = siteName, ids = batch.Select(pair => pair.Number).Distinct().ToArray() };
                data = await AskAsync<AnimeThemesSchema.ExternalSiteData>(ExternalSiteQuery, variables, cancellationToken, optional: IsDeprecated(site)).ConfigureAwait(false);
            }
            catch (GraphQlRejectedException ex) when (IsDeprecated(site))
            {
                _logger.LogInformation("animethemes.moe no longer looks anime up by {Site} ID: {Reason}", site, ex.Message);
                return result;
            }

            var found = Models(data.FindAnimeByExternalSite);
            foreach (var (text, number) in batch)
            {
                // The link is checked again: an answer is only trusted for the ID it carries.
                result[text] = found
                    .Where(anime => (anime.Resources ?? []).Any(resource =>
                        resource.ExternalId == number && string.Equals(resource.Site, site, StringComparison.OrdinalIgnoreCase)))
                    .ToArray();
            }
        }

        _logger.LogDebug(
            "animethemes.moe lookup by {Site}: {Found} of {Requested} IDs found",
            site,
            result.Count(pair => pair.Value.Length > 0),
            requested.Count);
        return result;
    }

    /// <summary>
    /// Searches anime by title, synonyms included.
    /// </summary>
    /// <param name="title">Search text.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>Matching anime with covers, other titles, franchise and theme stubs, best first as ranked by the API.</returns>
    /// <exception cref="HttpRequestException">animethemes.moe could not be reached.</exception>
    public async Task<Anime[]> SearchAsync(string title, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(title))
        {
            return [];
        }

        var data = await AskAsync<AnimeThemesSchema.SearchData>(SearchQuery, new { text = title.Trim() }, cancellationToken).ConfigureAwait(false);
        return Models(data.Search?.Anime).ToArray();
    }

    /// <summary>
    /// Gets one anime with all its themes.
    /// </summary>
    /// <param name="id">animethemes.moe anime ID.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The anime, or null when it does not exist.</returns>
    /// <exception cref="HttpRequestException">animethemes.moe could not be reached.</exception>
    public async Task<Anime?> GetAnimeAsync(int id, CancellationToken cancellationToken)
        => await GetAnimeAsync([id], cancellationToken).ConfigureAwait(false) is [var anime, ..] ? anime : null;

    /// <summary>
    /// Gets several anime with all their themes.
    /// </summary>
    /// <param name="ids">animethemes.moe anime IDs.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The anime that exist, in no particular order.</returns>
    /// <exception cref="HttpRequestException">animethemes.moe could not be reached.</exception>
    public async Task<IReadOnlyList<Anime>> GetAnimeAsync(IEnumerable<int> ids, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(ids);

        var result = new List<Anime>();
        foreach (var batch in ids.Where(id => id > 0).Distinct().Chunk(Batch))
        {
            var data = await AskAsync<AnimeThemesSchema.AnimeData>(AnimeQuery, new { ids = batch }, cancellationToken).ConfigureAwait(false);

            // An ignored filter must never hand back unrelated anime.
            result.AddRange(Models(data.AnimePagination?.Data).Where(anime => batch.Contains(anime.Id)));
        }

        return result;
    }

    /// <summary>
    /// Gets the anime animethemes.moe groups into one franchise.
    /// </summary>
    /// <param name="slug">Series slug, such as <c>kaguya_sama_wa_kokurasetai</c>.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The entries of the franchise without their files; empty when the series does not exist.</returns>
    /// <exception cref="HttpRequestException">animethemes.moe could not be reached.</exception>
    public async Task<IReadOnlyList<Anime>> GetSeriesAsync(string slug, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(slug))
        {
            return [];
        }

        var data = await AskAsync<AnimeThemesSchema.SeriesData>(SeriesQuery, new { slug = slug.Trim() }, cancellationToken).ConfigureAwait(false);
        return Models(data.Series?.Anime?.Nodes);
    }

    /// <summary>
    /// Tells whether animethemes.moe marks lookups by a site as deprecated. They work today; the day
    /// they stop, anime with only that ID fall back to their titles instead of looking like an outage.
    /// </summary>
    private static bool IsDeprecated(string site) => string.Equals(site, Sites.Kitsu, StringComparison.OrdinalIgnoreCase);

    private static List<Anime> Models(IEnumerable<AnimeThemesSchema.AnimeNode?>? nodes)
        => (nodes ?? []).OfType<AnimeThemesSchema.AnimeNode>().Select(node => node.ToModel()).DistinctBy(anime => anime.Id).ToList();

    private async Task<T> AskAsync<T>(string query, object variables, CancellationToken cancellationToken, bool optional = false)
        where T : class
    {
        try
        {
            var client = _clientFactory.CreateClient(HttpClientName);
            var answer = await GraphQl.AskAsync<T>(client, Service, query, variables, cancellationToken).ConfigureAwait(false);
            if (answer.Errors.Count > 0)
            {
                throw new GraphQlRejectedException(Service + " refused the request: " + answer.Errors[0]);
            }

            if ((int)answer.Status is < 200 or > 299)
            {
                throw GraphQl.Refused(Service, answer.Status);
            }

            var data = answer.Data ?? throw new HttpRequestException(Service + " sent an empty answer");
            _health.Succeeded();
            return data;
        }
        catch (GraphQlRejectedException) when (optional)
        {
            // The service answers; it just does not know this question any more.
            throw;
        }
        catch (HttpRequestException ex)
        {
            _health.Failed(ex);
            throw;
        }
    }
}

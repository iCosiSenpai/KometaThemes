using System.Net;
using Jellyfin.Plugin.KometaThemes.AniList;
using Jellyfin.Plugin.KometaThemes.AnimeThemes;
using Jellyfin.Plugin.KometaThemes.Caching;
using Jellyfin.Plugin.KometaThemes.Configuration;
using Jellyfin.Plugin.KometaThemes.Models;
using Jellyfin.Plugin.KometaThemes.Resolving;
using Jellyfin.Plugin.KometaThemes.Sync;
using MediaBrowser.Controller.Entities;
using MediaBrowser.Controller.Entities.TV;
using MediaBrowser.Model.Entities;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;

namespace Jellyfin.Plugin.KometaThemes.Tests;

/// <summary>
/// What happens when animethemes.moe does not answer, as from November 2026 when its REST API was
/// switched off: nothing is forgotten, nothing changes on disk, and the owner is told.
/// </summary>
public sealed class OutageTests : IDisposable
{
    private readonly TempFolder _temp = TestSupport.TempFolder();
    private readonly SourceHealth _health = new();
    private int _requests;

    public void Dispose() => _temp.Dispose();

    private AnimeThemesClient DeadSource()
    {
        var factory = new Mock<IHttpClientFactory>();
        factory.Setup(f => f.CreateClient(AnimeThemesClient.HttpClientName))
            .Returns(() => new HttpClient(new Dead(() => _requests++)) { BaseAddress = AnimeThemesClient.Endpoint });
        return new AnimeThemesClient(factory.Object, _health, NullLogger<AnimeThemesClient>.Instance);
    }

    private static IHttpClientFactory NoServer()
    {
        var factory = new Mock<IHttpClientFactory>();
        factory.Setup(f => f.CreateClient(It.IsAny<string>())).Returns(() => new HttpClient(new Dead(() => { })) { BaseAddress = new Uri("https://example.test/") });
        return factory.Object;
    }

    private static Series Show(string name, string? aniList = null, string? myAnimeList = null)
    {
        var series = new Series { Id = Guid.NewGuid(), Name = name };
        if (aniList != null)
        {
            series.SetProviderId("AniList", aniList);
        }

        if (myAnimeList != null)
        {
            series.SetProviderId("MyAnimeList", myAnimeList);
        }

        return series;
    }

    [Fact]
    public async Task WhatIsKnown_IsStillUsed_AndTheRestWaits()
    {
        using var cache = new JsonResolutionCache(TestSupport.Paths(_temp.Path), NullLogger<JsonResolutionCache>.Instance);
        var anime = TestSupport.Fixture("kaguya-s1");
        var client = DeadSource();
        var titles = new TitleSearchResolver(client, cache, NullLogger<TitleSearchResolver>.Instance);
        var resolver = new AnimeResolver(client, cache, titles, NullLogger<AnimeResolver>.Instance);

        var unknown = Show("Unknown", aniList: "1");
        var known = Show("Known", aniList: "101921");
        var laterId = Show("Later ID", aniList: "2", myAnimeList: "37999");
        var byTitle = Show("By title");
        var missing = Show("Missing");
        cache.SetPositive("AniList:101921", [anime]);
        cache.SetPositive("MyAnimeList:37999", [anime]);
        cache.SetPositive(TitleSearchResolver.CacheKey(TitleSearchResolver.QueryFor(byTitle)), [anime]);
        cache.SetNegative(TitleSearchResolver.CacheKey(TitleSearchResolver.QueryFor(missing)));

        var results = await resolver.ResolveAsync([unknown, known, laterId, byTitle, missing], new PluginConfiguration(), CancellationToken.None);

        Assert.Equal(MatchState.Unavailable, results[unknown.Id].State);
        Assert.Equal(MatchState.Matched, results[known.Id].State);

        // Its first ID could not be asked: a match by a later one might be a different entry.
        Assert.Equal(MatchState.Unavailable, results[laterId.Id].State);
        Assert.Equal(MatchState.Matched, results[byTitle.Id].State);
        Assert.Equal(MatchState.NotFound, results[missing.Id].State);
        Assert.Equal(1, _requests);
    }

    [Fact]
    public async Task AnEntryWithoutThemes_StoredByASequelLookup_IsNotAMatch()
    {
        using var cache = new JsonResolutionCache(TestSupport.Paths(_temp.Path), NullLogger<JsonResolutionCache>.Instance);
        var client = DeadSource();
        var resolver = new AnimeResolver(client, cache, new TitleSearchResolver(client, cache, NullLogger<TitleSearchResolver>.Instance), NullLogger<AnimeResolver>.Instance);
        cache.SetPositive("AniList:5", [TestSupport.Anime(5)]);

        var item = Show("Empty", aniList: "5");
        var results = await resolver.ResolveAsync([item], new PluginConfiguration { EnableTitleFallback = false }, CancellationToken.None);

        Assert.Equal(MatchState.NotFound, results[item.Id].State);
        Assert.Equal(0, _requests);
    }

    [Fact]
    public async Task ASeasonInParts_GetsTheThemesOfTheLastOneToo()
    {
        // Bleach's season 17 began in 2022 and its fourth part came out in 2026: past the years the
        // themes are first read for. All of it is in the cache, so nothing needs the site.
        using var cache = new JsonResolutionCache(TestSupport.Paths(_temp.Path), NullLogger<JsonResolutionCache>.Instance);
        (int Id, string Name, int Year, string Season, int AniList, int Month, int Episodes)[] entries =
        [
            (318, "BLEACH", 2004, "Fall", 269, 10, 366),
            (3921, "BLEACH: Sennen Kessen-hen", 2022, "Fall", 116674, 10, 13),
            (4114, "BLEACH: Sennen Kessen-hen - Ketsubetsu-tan", 2023, "Summer", 159322, 7, 13),
            (4416, "BLEACH: Sennen Kessen-hen - Soukoku-tan", 2024, "Fall", 169755, 10, 14),
            (4923, "BLEACH: Sennen Kessen-hen - Kashin-tan", 2026, "Summer", 185753, 7, 10),
        ];
        var animes = entries.Select(e => TestSupport.Anime(e.Id, TestSupport.Theme(e.Id * 10, ThemeType.OP, 1, "Song " + e.Id, episodes: "1-")) with
        {
            Name = e.Name,
            Year = e.Year,
            Season = e.Season,
            MediaFormat = "TV",
            Series = [new AnimeSeries(1, "Bleach", "bleach")],
            Resources = e.Id == 318 ? [new Resource(269, "AniList")] : null,
        }).ToList();
        cache.SetText("series:bleach", System.Text.Json.JsonSerializer.Serialize(animes));

        // What AniList said is past its date, and AniList is down too: its last answer still counts.
        cache.SetText("anilist-sequels-known:269", System.Text.Json.JsonSerializer.Serialize(entries.Skip(1).Select(e => new AniListSeason(e.AniList, "TV", e.Episodes, e.Year, e.Month, e.Name))), keep: true);
        foreach (var (anime, entry) in animes.Zip(entries))
        {
            cache.SetPositive("anime:" + anime.Id, [anime]);
            cache.SetPositive("AniList:" + entry.AniList, [anime]);
        }

        var client = DeadSource();
        var resolver = new AnimeResolver(client, cache, new TitleSearchResolver(client, cache, NullLogger<TitleSearchResolver>.Instance), NullLogger<AnimeResolver>.Instance);
        var seasons = new SeasonResolver(client, new AniListClient(NoServer(), NullLogger<AniListClient>.Instance), resolver, cache, NullLogger<SeasonResolver>.Instance);
        var season = Guid.NewGuid();

        var plan = await seasons.ResolveAsync(
            Show("Bleach"),
            Resolution.Found([animes[0]], "matched by AniList ID 269"),
            [new SeasonInfo(Guid.NewGuid(), new LibrarySeason(1, 2004, 10, 0), false), new SeasonInfo(season, new LibrarySeason(17, 2022, 10, 50), true)],
            new PluginConfiguration(),
            CancellationToken.None);

        Assert.Equal([3921, 4114, 4416, 4923], plan.Seasons[season].Animes.Select(a => a.Id));
        Assert.Equal(0, _requests);
    }

    [Fact]
    public async Task ACheck_FailsAndSaysWhy_OnceInActivity()
    {
        using var activity = new ActivityLog(TestSupport.Paths(_temp.Path), NullLogger<ActivityLog>.Instance);

        // The library is not even read: nothing but the source is asked.
        using var runner = new SyncRunner(DeadSource(), _health, null!, null!, null!, null!, activity, new Library.LibraryIndex(null!, null!, null!, null!), NullLogger<SyncRunner>.Instance);

        for (var i = 0; i < 2; i++)
        {
            var error = await Assert.ThrowsAsync<SourceUnavailableException>(() => runner.RunScheduledAsync(new Progress<double>(), CancellationToken.None));
            Assert.Contains("503", error.Message, StringComparison.Ordinal);
            Assert.Contains("files are untouched", error.Message, StringComparison.Ordinal);
            Assert.Equal((false, "failed", error.Message), (runner.Status.Running, runner.Status.Outcome, runner.Status.Message));
        }

        Assert.Equal(ActivityKind.Failed, Assert.Single(activity.Latest(10)).Kind);
    }

    [Fact]
    public async Task AStartedCheck_IsRunningAtOnce()
    {
        using var activity = new ActivityLog(TestSupport.Paths(_temp.Path), NullLogger<ActivityLog>.Instance);
        using var runner = new SyncRunner(DeadSource(), _health, null!, null!, null!, null!, activity, new Library.LibraryIndex(null!, null!, null!, null!), NullLogger<SyncRunner>.Instance);

        // The answer to "Check now" is this status: the page follows the check only when it says so.
        var before = DateTime.UtcNow;
        Assert.True(runner.TryStart(false));
        var status = runner.Status;
        Assert.Equal("manual", status.Trigger);
        Assert.True(status.StartedUtc >= before);
        Assert.True(status.Running || status.FinishedUtc != null);

        for (var i = 0; i < 500 && runner.Status.Running; i++)
        {
            await Task.Delay(10);
        }

        Assert.Equal((false, "failed", status.StartedUtc), (runner.Status.Running, runner.Status.Outcome, runner.Status.StartedUtc));
    }

    [Theory]
    [InlineData(179, 0, 0, 0, "Checked 179 anime: nothing new to download")]
    [InlineData(10, 1, 1, 0, "Checked 10 anime: 1 file downloaded, 1 needs attention")]
    [InlineData(10, 5, 2, 3, "Checked 10 anime: 5 files downloaded, 2 need attention, 3 skipped because animethemes.moe did not answer")]
    public void TheSummary_SaysWhatHappened(int done, int downloaded, int problems, int unavailable, string expected)
        => Assert.Equal(expected, SyncRunner.Summarize(done, downloaded, problems, unavailable));

    private sealed class Dead(Action onRequest) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            onRequest();
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.ServiceUnavailable));
        }
    }
}

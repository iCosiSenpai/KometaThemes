using System.Net;
using System.Text;
using Jellyfin.Plugin.KometaThemes.AnimeThemes;
using Jellyfin.Plugin.KometaThemes.Http;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;

namespace Jellyfin.Plugin.KometaThemes.Tests;

/// <summary>
/// Retry handling and the animethemes.moe client, against a fake server.
/// </summary>
public class HttpTests
{
    private sealed class FakeServer : HttpMessageHandler
    {
        private readonly Func<HttpRequestMessage, int, CancellationToken, Task<HttpResponseMessage>> _answer;

        public FakeServer(Func<HttpRequestMessage, int, Task<HttpResponseMessage>> answer) => _answer = (r, c, _) => answer(r, c);

        public FakeServer(Func<HttpRequestMessage, int, CancellationToken, Task<HttpResponseMessage>> answer) => _answer = answer;

        public int Calls { get; private set; }

        public List<Uri> Requests { get; } = [];

        public List<string> Bodies { get; } = [];

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Requests.Add(request.RequestUri!);
            Bodies.Add(request.Content == null ? string.Empty : await request.Content.ReadAsStringAsync(cancellationToken));
            return await _answer(request, ++Calls, cancellationToken);
        }
    }

    private static HttpResponseMessage Json(string body, HttpStatusCode status = HttpStatusCode.OK)
        => new(status) { Content = new StringContent(body, Encoding.UTF8, "application/json") };

    private static RetryHandler Retry(HttpMessageHandler inner) => new(NullLogger<RetryHandler>.Instance)
    {
        InnerHandler = inner,
        BaseDelay = TimeSpan.FromMilliseconds(1),
        AttemptTimeout = TimeSpan.FromMilliseconds(200),
    };

    [Fact]
    public async Task Retry_RecoversFromTransientErrors()
    {
        var server = new FakeServer((_, call) => Task.FromResult(call < 3 ? new HttpResponseMessage(HttpStatusCode.BadGateway) : Json("{}")));
        using var client = new HttpClient(Retry(server));

        using var response = await client.GetAsync(new Uri("https://example.test/"));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(3, server.Calls);
    }

    [Fact]
    public async Task Retry_DoesNotRetryClientErrors()
    {
        var server = new FakeServer((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.NotFound)));
        using var client = new HttpClient(Retry(server));

        using var response = await client.GetAsync(new Uri("https://example.test/"));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal(1, server.Calls);
    }

    [Fact]
    public async Task Retry_TurnsTimeoutsIntoHttpRequestException()
    {
        // 1.x let Polly's TimeoutRejectedException escape, which no caller handled.
        var server = new FakeServer(async (_, _, token) =>
        {
            await Task.Delay(TimeSpan.FromSeconds(5), token);
            return Json("{}");
        });
        using var client = new HttpClient(Retry(server));

        await Assert.ThrowsAsync<HttpRequestException>(() => client.GetAsync(new Uri("https://example.test/")));
        Assert.Equal(4, server.Calls);
    }

    [Fact]
    public async Task Retry_StopsWhenTheCallerCancels()
    {
        var server = new FakeServer(async (_, _, token) =>
        {
            await Task.Delay(TimeSpan.FromSeconds(5), token);
            return Json("{}");
        });
        using var client = new HttpClient(Retry(server));
        using var cts = new CancellationTokenSource(TimeSpan.FromMilliseconds(50));

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => client.GetAsync(new Uri("https://example.test/"), cts.Token));
        Assert.Equal(1, server.Calls);
    }

    [Fact]
    public async Task Retry_WaitsForTheBudgetBeforeTheClockStarts()
    {
        // Two thirds of a second between requests against attempts of 200 ms: the wait used to eat the time
        // limit, and the request was reported as timed out without ever having been sent.
        using var throttle = new ApiThrottle("test", () => ApiThrottle.MaxRatePerMinute);
        for (var i = 0; i < 10; i++)
        {
            await throttle.WaitAsync(CancellationToken.None);
        }

        var server = new FakeServer((_, _) => Task.FromResult(Json("{}")));
        var handler = Retry(server);
        handler.Throttle = throttle;
        using var client = new HttpClient(handler);

        using var response = await client.GetAsync(new Uri("https://example.test/"));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(1, server.Calls);
    }

    [Fact]
    public async Task Retry_CoversTheBody_WhenAskedTo()
    {
        // Headers arrive, the body never does: nothing bounded that wait.
        var server = new FakeServer((_, call) => Task.FromResult(call == 1
            ? new HttpResponseMessage(HttpStatusCode.OK) { Content = new StreamContent(new StalledStream()) }
            : Json("{\"ok\":true}")));
        var handler = Retry(server);
        handler.BodyLimit = 1024;
        using var client = new HttpClient(handler);

        Assert.Equal("{\"ok\":true}", await client.GetStringAsync(new Uri("https://example.test/")));
        Assert.Equal(2, server.Calls);
    }

    [Fact]
    public async Task Retry_RefusesABodyOverTheLimit()
    {
        var server = new FakeServer((_, _) => Task.FromResult(Json(new string('x', 5000))));
        var handler = Retry(server);
        handler.BodyLimit = 1024;
        using var client = new HttpClient(handler);

        await Assert.ThrowsAsync<HttpRequestException>(() => client.GetStringAsync(new Uri("https://example.test/")));
    }

    private static string Fixture(string name) => File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Fixtures", name + ".json"));

    private static (AnimeThemesClient Client, SourceHealth Health) Source(HttpMessageHandler server)
    {
        var factory = new Mock<IHttpClientFactory>();
        factory.Setup(f => f.CreateClient(AnimeThemesClient.HttpClientName))
            .Returns(() => new HttpClient(server, disposeHandler: false) { BaseAddress = AnimeThemesClient.Endpoint });
        var health = new SourceHealth();
        return (new AnimeThemesClient(factory.Object, health, NullLogger<AnimeThemesClient>.Instance), health);
    }

    private static AnimeThemesClient Client(HttpMessageHandler server) => Source(server).Client;

    [Fact]
    public async Task FindByExternalIds_AsksInOneRequest_AndRechecksTheLink()
    {
        var server = new FakeServer((_, _) => Task.FromResult(Json(Fixture("graphql-external"))));

        var result = await Client(server).FindByExternalIdsAsync("AniList", ["101921", "999999", "not-a-number"], CancellationToken.None);

        Assert.Equal(AnimeThemesClient.Endpoint, server.Requests.Single());
        using var sent = System.Text.Json.JsonDocument.Parse(server.Bodies.Single());
        var variables = sent.RootElement.GetProperty("variables");
        Assert.Equal("ANILIST", variables.GetProperty("site").GetString());
        Assert.Equal([101921, 999999], variables.GetProperty("ids").EnumerateArray().Select(id => id.GetInt32()));
        Assert.Equal(1386, Assert.Single(result["101921"]).Id);
        Assert.Empty(result["999999"]);
        Assert.Empty(result["not-a-number"]);
    }

    [Theory]
    [InlineData("aniSearch", "1")]
    [InlineData("AniList", "abc")]
    public async Task FindByExternalIds_AsksNothing_WhenNothingCanMatch(string site, string id)
    {
        var server = new FakeServer((_, _) => throw new InvalidOperationException("no request expected"));
        Assert.Empty((await Client(server).FindByExternalIdsAsync(site, [id], CancellationToken.None))[id]);
    }

    [Fact]
    public async Task GetAnime_ReadsEverythingTheRestApiGave()
    {
        var server = new FakeServer((_, _) => Task.FromResult(Json(Fixture("graphql-anime"))));

        var found = await Client(server).GetAnimeAsync([1386, 1387], CancellationToken.None);

        // The same two entries, saved from the REST API before it was switched off.
        foreach (var (id, saved) in new[] { (1386, TestSupport.Fixture("kaguya-s1")), (1387, TestSupport.Fixture("kaguya-s2")) })
        {
            var anime = found.Single(a => a.Id == id);
            Assert.Equal(saved.Name, anime.Name);
            Assert.Equal(saved.Slug, anime.Slug);
            Assert.Equal(saved.Year, anime.Year);
            Assert.Equal(saved.Season, anime.Season);
            Assert.Equal(saved.MediaFormat, anime.MediaFormat);
            Assert.Equal(saved.GetExternalId("AniList"), anime.GetExternalId("AniList"));
            Assert.Equal(saved.GetExternalId("MyAnimeList"), anime.GetExternalId("MyAnimeList"));
            Assert.NotNull(anime.GetCover(large: false));
            Assert.Equal("kaguya_sama_wa_kokurasetai", Assert.Single(anime.Series!).Slug);

            // Themes and their files are what the state files on disk refer to: same IDs, same links.
            var before = Jellyfin.Plugin.KometaThemes.Themes.ThemeCatalog.All([saved]);
            var now = Jellyfin.Plugin.KometaThemes.Themes.ThemeCatalog.All([anime]);
            Assert.Equal(
                before.Select(c => (c.Theme.Id, c.Code, c.Title, c.Artists, c.Episodes, c.Video.Audio!.Link, c.Video.Link, c.Video.Source, c.Video.Overlap, c.Video.Resolution)),
                now.Select(c => (c.Theme.Id, c.Code, c.Title, c.Artists, c.Episodes, c.Video.Audio!.Link, c.Video.Link, c.Video.Source, c.Video.Overlap, c.Video.Resolution)));
        }
    }

    [Fact]
    public async Task GetAnime_DropsAnimeThatWereNotAskedFor()
    {
        var server = new FakeServer((_, _) => Task.FromResult(Json(Fixture("graphql-anime"))));
        Assert.Null(await Client(server).GetAnimeAsync(42, CancellationToken.None));
    }

    [Fact]
    public async Task Search_KeepsTheOtherTitles_ForMatching()
    {
        var server = new FakeServer((_, _) => Task.FromResult(Json(Fixture("graphql-search"))));

        var results = await Client(server).SearchAsync("Takagi-san", CancellationToken.None);

        var first = results.Single(a => a.Id == 1448);
        Assert.Equal("Karakai Jouzu no Takagi-san", first.Name);
        Assert.NotEmpty(first.Synonyms!);
        Assert.DoesNotContain(first.Synonyms!, s => s.Text == first.Name);
        Assert.Empty(await Client(server).SearchAsync("  ", CancellationToken.None));
    }

    [Fact]
    public async Task GetSeries_ReadsTheFranchise_AndAnUnknownOneIsEmpty()
    {
        var server = new FakeServer((_, call) => Task.FromResult(Json(call == 1 ? Fixture("graphql-series") : "{\"data\":{\"series\":null}}")));
        var client = Client(server);

        var members = await client.GetSeriesAsync("kaguya_sama_wa_kokurasetai", CancellationToken.None);
        Assert.Contains(members, m => m.Id == 1386 && m.Season == "Winter" && m.MediaFormat == "TV");
        Assert.Contains(members, m => m.Id == 1387 && m.Season == "Spring");
        Assert.Empty(await client.GetSeriesAsync("nope", CancellationToken.None));
    }

    [Fact]
    public async Task ValuesThisVersionDoesNotKnow_AreNotErrors()
    {
        const string body = """
            {"data":{"animePagination":{"data":[null,{"id":7,"slug":"x","season":"MONSOON","format":"HOLOGRAM","title":{"romaji":null,"english":"X"},
            "animethemes":[{"id":70,"type":"IN","slug":"IN1"},{"id":71,"type":"OP","sequence":null,"slug":"OP","song":{"id":1,"title":{"romaji":"Song"},"performances":[{"artist":{"id":5,"name":{"main":"A"}}},{"artist":{"id":5,"name":{"main":"A"}}},{"artist":null}]},
            "animethemeentries":[{"id":1,"episodes":"1-","videos":{"nodes":[{"id":2,"link":"https://v.animethemes.moe/x.webm","source":"TELEPATHY","overlap":"TRANS","audio":{"id":3,"link":"https://a.animethemes.moe/x.ogg"}}]}}]}]}]}}}
            """;
        var anime = await Client(new FakeServer((_, _) => Task.FromResult(Json(body)))).GetAnimeAsync(7, CancellationToken.None);

        Assert.Equal("X", anime!.Name);
        Assert.Null(anime.Season);
        Assert.Null(anime.MediaFormat);
        Assert.Equal(Models.ThemeType.Other, anime.Themes![0].Type);
        Assert.Equal("A", anime.Themes[1].Song!.ArtistNames);
        var video = anime.Themes[1].Entries![0].Videos![0];
        Assert.Equal(Models.VideoSource.Unknown, video.Source);
        Assert.Equal(Models.OverlapType.Transition, video.Overlap);
    }

    public static TheoryData<string, int, bool> Unanswered => new()
    {
        { "<html>maintenance</html>", 503, false },
        { "<html>maintenance</html>", 200, false },
        { "{\"data\":null}", 200, false },
        { "gone", 404, true },
        { "{\"errors\":[{\"message\":\"Cannot query field\"}]}", 200, true },
        { "{\"data\":{\"animePagination\":{\"data\":[]}},\"errors\":[{\"message\":\"Internal server error\"}]}", 200, true },
    };

    [Theory]
    [MemberData(nameof(Unanswered))]
    public async Task AnUnansweredRequest_IsNeverReadAsNotFound(string body, int status, bool needsUpdate)
    {
        // The last case carries data next to the error: read as "no such anime", it would have removed files.
        var (client, health) = Source(new FakeServer((_, _) => Task.FromResult(Json(body, (HttpStatusCode)status))));

        await Assert.ThrowsAnyAsync<HttpRequestException>(() => client.GetAnimeAsync(1386, CancellationToken.None));
        await Assert.ThrowsAnyAsync<HttpRequestException>(() => client.FindByExternalIdsAsync("AniList", ["1"], CancellationToken.None));

        Assert.Equal("down", health.Status.State);
        Assert.Equal(needsUpdate, health.Status.NeedsUpdate);
        Assert.Equal(2, health.ConsecutiveFailures);
    }

    [Fact]
    public async Task Health_RecoversWithTheNextAnswer()
    {
        var (client, health) = Source(new FakeServer((_, call) => Task.FromResult(call == 1 ? new HttpResponseMessage(HttpStatusCode.ServiceUnavailable) : Json("{\"data\":{\"name\":\"Query\"}}"))));
        Assert.Equal("unknown", health.Status.State);

        await Assert.ThrowsAsync<HttpRequestException>(() => client.PingAsync(CancellationToken.None));
        Assert.Equal("down", health.Status.State);
        Assert.NotNull(health.Status.SinceUtc);

        await client.PingAsync(CancellationToken.None);
        Assert.Equal(("ok", 0), (health.Status.State, health.ConsecutiveFailures));
        Assert.Null(health.Status.Error);
    }

    [Fact]
    public async Task KitsuLookups_MayDisappear_WithoutLookingLikeAnOutage()
    {
        // animethemes.moe marks them as deprecated.
        var (client, health) = Source(new FakeServer((_, _) => Task.FromResult(Json("{\"errors\":[{\"message\":\"Value KITSU does not exist in ResourceSite enum\"}]}"))));

        Assert.Empty((await client.FindByExternalIdsAsync("Kitsu", ["41373"], CancellationToken.None))["41373"]);
        Assert.NotEqual("down", health.Status.State);
        await Assert.ThrowsAsync<GraphQlRejectedException>(() => client.FindByExternalIdsAsync("AniList", ["1"], CancellationToken.None));
    }

    private sealed class StalledStream : MemoryStream
    {
        public override async ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken cancellationToken = default)
        {
            await Task.Delay(Timeout.Infinite, cancellationToken);
            return 0;
        }

        public override async Task<int> ReadAsync(byte[] buffer, int offset, int count, CancellationToken cancellationToken)
        {
            await Task.Delay(Timeout.Infinite, cancellationToken);
            return 0;
        }

        public override async Task CopyToAsync(Stream destination, int bufferSize, CancellationToken cancellationToken)
            => await Task.Delay(Timeout.Infinite, cancellationToken);
    }

    [Fact]
    public async Task Throttle_PacesRequests()
    {
        using var throttle = new ApiThrottle("test", () => 600);
        var watch = System.Diagnostics.Stopwatch.StartNew();
        for (var i = 0; i < 14; i++)
        {
            await throttle.WaitAsync(CancellationToken.None);
        }

        // 10 burst tokens, then one every 100 ms.
        Assert.True(watch.ElapsedMilliseconds >= 300, $"took {watch.ElapsedMilliseconds} ms");
    }
}

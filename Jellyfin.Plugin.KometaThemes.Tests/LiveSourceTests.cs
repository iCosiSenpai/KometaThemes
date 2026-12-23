using System.Net.Http;
using Jellyfin.Plugin.KometaThemes.AnimeThemes;
using Jellyfin.Plugin.KometaThemes.Configuration;
using Jellyfin.Plugin.KometaThemes.Models;
using Jellyfin.Plugin.KometaThemes.Api;
using Jellyfin.Plugin.KometaThemes.Themes;
using MediaBrowser.Controller;
using Microsoft.Extensions.DependencyInjection;
using Moq;

namespace Jellyfin.Plugin.KometaThemes.Tests;

/// <summary>
/// The real animethemes.moe, asked with the plugin's own client and services. Run weekly by
/// <c>.github/workflows/source.yml</c>, and by hand with <c>KT_LIVE=1</c>; skipped everywhere else, so
/// that no other test depends on a site being up.
/// </summary>
[Trait("Category", "Live")]
public sealed class LiveSourceTests : IDisposable
{
    private const int Kaguya = 1386;

    private readonly TempFolder _temp = TestSupport.TempFolder();
    private readonly ServiceProvider _services;
    private readonly AnimeThemesClient _client;

    public LiveSourceTests()
    {
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddSingleton(TestSupport.Paths(_temp.Path));
        new PluginServiceRegistrator().RegisterServices(services, new Mock<IServerApplicationHost>().Object);
        _services = services.BuildServiceProvider();
        _client = _services.GetRequiredService<AnimeThemesClient>();
    }

    public void Dispose()
    {
        _services.Dispose();
        _temp.Dispose();
    }

    [LiveFact]
    public async Task AnAnime_IsFoundByItsIds_WithSongsThatCanBeDownloaded()
    {
        var found = await _client.FindByExternalIdsAsync(Sites.AniList, ["101921"], CancellationToken.None);
        var anime = Assert.Single(found["101921"], a => a.Id == Kaguya);

        var songs = ThemeCatalog.Select([anime], new PluginConfiguration().AudioSettings, 10);
        Assert.Contains(songs, s => s.Theme.Type == ThemeType.OP);
        Assert.All(ThemeCatalog.All([anime]), choice => Assert.False(string.IsNullOrWhiteSpace(choice.Theme.Song?.Title)));

        var link = songs[0].Video.Audio?.Link;
        Assert.StartsWith("https://", link, StringComparison.Ordinal);
        using var http = _services.GetRequiredService<IHttpClientFactory>().CreateClient(ThemeInstaller.HttpClientName);
        using var response = await http.GetAsync(new Uri(link!), HttpCompletionOption.ResponseHeadersRead, CancellationToken.None);
        response.EnsureSuccessStatusCode();
        Assert.StartsWith("audio/", response.Content.Headers.ContentType?.MediaType, StringComparison.Ordinal);
        Assert.True(response.Content.Headers.ContentLength is null or > 100_000);
    }

    [LiveFact]
    public async Task AnAnime_IsFoundByItsTitle()
        => Assert.Contains(await _client.SearchAsync("Kaguya-sama wa Kokurasetai", CancellationToken.None), a => a.Id == Kaguya);

    [LiveFact]
    public async Task AFranchise_ListsItsSeasonsWithTheirDates()
    {
        var anime = await _client.GetAnimeAsync(Kaguya, CancellationToken.None);
        var slug = Assert.Single(anime!.Series!).Slug!;
        var entries = await _client.GetSeriesAsync(slug, CancellationToken.None);

        Assert.True(entries.Count >= 4);
        Assert.All(entries, entry => Assert.True(entry.Year is > 2000));
    }

    [AttributeUsage(AttributeTargets.Method)]
    private sealed class LiveFactAttribute : FactAttribute
    {
        public LiveFactAttribute()
        {
            if (Environment.GetEnvironmentVariable("KT_LIVE") != "1")
            {
                Skip = "Asks the live site: set KT_LIVE=1 to run it.";
            }
        }
    }
}

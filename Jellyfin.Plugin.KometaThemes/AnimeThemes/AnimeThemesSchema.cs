using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.Linq;
using Jellyfin.Plugin.KometaThemes.Models;

namespace Jellyfin.Plugin.KometaThemes.AnimeThemes;

/// <summary>
/// The part of the animethemes.moe GraphQL schema the plugin reads, and how it becomes the plugin's own models.
/// </summary>
/// <remarks>
/// The models keep the words of the retired REST API ("TV Short", "Winter", "Small Cover"): the season
/// and title matchers compare them, and caches already on disk contain them. GraphQL spells the same
/// values as enum names, so they are translated here and nowhere else. An enum value this version does
/// not know reads as null or as the harmless default, never as an error.
/// </remarks>
internal static class AnimeThemesSchema
{
    /// <summary>What a search result or a franchise member carries: enough to rank and show it.</summary>
    public const string SummaryFields = """
        id slug year season format
        title { romaji english native }
        synonyms { text }
        images(first: 10) { nodes { facet link } }
        series(first: 10) { nodes { id name slug } }
        animethemes(first: 100) { id type sequence slug }
        """;

    /// <summary>Everything about an anime: its links to other sites, songs, versions and files.</summary>
    public const string DetailFields = """
        id slug year season format
        title { romaji english native }
        synonyms { text }
        images(first: 10) { nodes { facet link } }
        series(first: 10) { nodes { id name slug } }
        resources(first: 100) { nodes { site externalId } }
        animethemes(first: 100) {
          id type sequence slug
          song { id title { romaji native } performances(first: 50) { artist { id slug name { main } } } }
          animethemeentries(first: 100) {
            id version episodes nsfw spoiler
            videos(first: 100) {
              nodes { id basename link resolution source overlap nc subbed lyrics size audio { id link size } }
            }
          }
        }
        """;

    private static readonly Dictionary<string, string> Formats = new(StringComparer.Ordinal)
    {
        ["TV"] = "TV",
        ["TV_SHORT"] = "TV Short",
        ["ONA"] = "ONA",
        ["OVA"] = "OVA",
        ["SPECIAL"] = "Special",
        ["MOVIE"] = "Movie",
    };

    private static readonly Dictionary<string, string> Seasons = new(StringComparer.Ordinal)
    {
        ["WINTER"] = "Winter",
        ["SPRING"] = "Spring",
        ["SUMMER"] = "Summer",
        ["FALL"] = "Fall",
    };

    private static readonly Dictionary<string, string> Facets = new(StringComparer.Ordinal)
    {
        ["SMALL_COVER"] = "Small Cover",
        ["LARGE_COVER"] = "Large Cover",
    };

    /// <summary>Sites whose IDs the plugin looks anime up by, in both spellings.</summary>
    private static readonly (string Site, string Name)[] Sites =
    [
        ("AniDB", "ANIDB"),
        ("AniList", "ANILIST"),
        ("MyAnimeList", "MAL"),
        ("Kitsu", "KITSU"),
    ];

    /// <summary>
    /// Gets the enum name of a site.
    /// </summary>
    /// <param name="site">Site, such as <c>AniList</c>.</param>
    /// <returns>The enum name, or null when the plugin does not look anime up by that site.</returns>
    public static string? SiteName(string site)
        => Sites.FirstOrDefault(pair => string.Equals(pair.Site, site, StringComparison.OrdinalIgnoreCase)).Name;

    private static string? Word(Dictionary<string, string> words, string? name)
        => name != null && words.TryGetValue(name, out var word) ? word : null;

    private static Collection<TModel>? Convert<TWire, TModel>(IEnumerable<TWire?>? items, Func<TWire, TModel> convert)
        where TWire : class
        => items == null ? null : new Collection<TModel>(items.OfType<TWire>().Select(convert).ToList());

    /// <summary>A relation, which GraphQL wraps in an object with a list of nodes.</summary>
    /// <typeparam name="T">Node type.</typeparam>
    /// <param name="Nodes">The related objects.</param>
    internal sealed record Connection<T>(IReadOnlyList<T?>? Nodes)
        where T : class;

    /// <summary>A title in several scripts.</summary>
    internal sealed record TitleNode(string? Romaji, string? English, string? Native);

    /// <summary>Another title.</summary>
    internal sealed record SynonymNode(string? Text);

    /// <summary>A cover.</summary>
    internal sealed record ImageNode(string? Facet, string? Link);

    /// <summary>A franchise an anime belongs to.</summary>
    internal sealed record SeriesNode(int Id, string? Name, string? Slug, Connection<AnimeNode>? Anime);

    /// <summary>A link to another site.</summary>
    internal sealed record ResourceNode(string? Site, int? ExternalId);

    /// <summary>A song.</summary>
    internal sealed record SongNode(int Id, TitleNode? Title, IReadOnlyList<PerformanceNode?>? Performances)
    {
        public Song ToModel()
        {
            // A group is credited once per member who sings: list it once, in billing order.
            var artists = (Performances ?? [])
                .Select(performance => performance?.Artist)
                .OfType<ArtistNode>()
                .Where(artist => !string.IsNullOrWhiteSpace(artist.Name?.Main))
                .DistinctBy(artist => artist.Id)
                .Select(artist => new Artist(artist.Id, artist.Name!.Main!, artist.Slug))
                .ToList();
            return new Song(Id, Title?.Romaji ?? Title?.Native, new Collection<Artist>(artists));
        }
    }

    /// <summary>One credit of a song.</summary>
    internal sealed record PerformanceNode(ArtistNode? Artist);

    /// <summary>An artist.</summary>
    internal sealed record ArtistNode(int Id, string? Slug, ArtistNameNode? Name);

    /// <summary>An artist's name.</summary>
    internal sealed record ArtistNameNode(string? Main);

    /// <summary>The sound of a video.</summary>
    internal sealed record AudioNode(int Id, string? Link, long? Size);

    /// <summary>One encode of a theme version.</summary>
    internal sealed record VideoNode(
        int Id,
        string? Basename,
        string? Link,
        int? Resolution,
        string? Source,
        string? Overlap,
        bool? Nc,
        bool? Subbed,
        bool? Lyrics,
        long? Size,
        AudioNode? Audio)
    {
        public Video ToModel()
            => new(
                Id,
                Basename,
                Enum.TryParse<VideoSource>(Source, ignoreCase: true, out var source) && Enum.IsDefined(source) ? source : VideoSource.Unknown,
                Overlap switch { "OVER" => OverlapType.Over, "TRANS" => OverlapType.Transition, _ => OverlapType.None },
                Link,
                Nc ?? false,
                Audio == null ? null : new Audio(Audio.Id, Audio.Link) { Size = Audio.Size })
            {
                Resolution = Resolution,
                Size = Size,
                Subbed = Subbed ?? false,
                Lyrics = Lyrics ?? false,
            };
    }

    /// <summary>One version of a theme.</summary>
    internal sealed record EntryNode(int Id, int? Version, string? Episodes, bool? Nsfw, bool? Spoiler, Connection<VideoNode>? Videos)
    {
        public AnimeThemeEntry ToModel()
            => new(Id, Version, Episodes, Nsfw ?? false, Spoiler ?? false, Convert(Videos?.Nodes, video => video.ToModel()));
    }

    /// <summary>An opening, an ending or an insert song.</summary>
    internal sealed record ThemeNode(int Id, string? Type, int? Sequence, string? Slug, SongNode? Song, IReadOnlyList<EntryNode?>? Animethemeentries)
    {
        public AnimeTheme ToModel()
            => new(
                Id,
                Type switch { "OP" => ThemeType.OP, "ED" => ThemeType.ED, _ => ThemeType.Other },
                Sequence,
                Slug,
                Song?.ToModel(),
                Convert(Animethemeentries, entry => entry.ToModel()));
    }

    /// <summary>An anime. Relations a query does not ask for stay null.</summary>
    internal sealed record AnimeNode(
        int Id,
        string? Slug,
        int? Year,
        string? Season,
        string? Format,
        TitleNode? Title,
        IReadOnlyList<SynonymNode?>? Synonyms,
        Connection<ImageNode>? Images,
        Connection<SeriesNode>? Series,
        Connection<ResourceNode>? Resources,
        IReadOnlyList<ThemeNode?>? Animethemes)
    {
        public Anime ToModel()
        {
            var name = Title?.Romaji ?? Title?.English ?? Title?.Native ?? Slug ?? string.Empty;

            // The main name was the only one the REST API gave besides the synonyms. The English and
            // Japanese titles now come apart and are as good as synonyms for matching by title.
            var titles = new[] { Title?.English, Title?.Native }
                .Concat((Synonyms ?? []).Select(synonym => synonym?.Text))
                .Where(text => !string.IsNullOrWhiteSpace(text) && !string.Equals(text, name, StringComparison.Ordinal))
                .Distinct(StringComparer.Ordinal)
                .Select(text => new AnimeSynonym(text))
                .ToList();

            return new Anime(
                Id,
                name,
                Slug ?? string.Empty,
                Year,
                Convert(Animethemes, theme => theme.ToModel()),
                Convert(Resources?.Nodes, resource => new Resource(
                    resource.ExternalId,
                    Sites.FirstOrDefault(pair => string.Equals(pair.Name, resource.Site, StringComparison.Ordinal)).Site ?? resource.Site)))
            {
                Season = Word(Seasons, Season),
                MediaFormat = Word(Formats, Format),
                Images = Convert(Images?.Nodes, image => new AnimeImage(Word(Facets, image.Facet) ?? image.Facet, image.Link)),
                Synonyms = new Collection<AnimeSynonym>(titles),
                Series = Convert(Series?.Nodes, series => new AnimeSeries(series.Id, series.Name, series.Slug)),
            };
        }
    }

    /// <summary>A page of anime.</summary>
    internal sealed record AnimePage(IReadOnlyList<AnimeNode?>? Data);

    /// <summary>Data of a lookup by an ID on another site.</summary>
    internal sealed record ExternalSiteData(IReadOnlyList<AnimeNode?>? FindAnimeByExternalSite);

    /// <summary>Data of a lookup by animethemes.moe IDs.</summary>
    internal sealed record AnimeData(AnimePage? AnimePagination);

    /// <summary>Data of a title search.</summary>
    internal sealed record SearchData(SearchResults? Search);

    /// <summary>Results of a title search.</summary>
    internal sealed record SearchResults(IReadOnlyList<AnimeNode?>? Anime);

    /// <summary>Data of a franchise lookup.</summary>
    internal sealed record SeriesData(SeriesNode? Series);

    /// <summary>Data of a request that only asks whether the service answers.</summary>
    internal sealed record PingData(string? Name);
}

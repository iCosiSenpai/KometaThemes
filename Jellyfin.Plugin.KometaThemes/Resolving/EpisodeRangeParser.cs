using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;

namespace Jellyfin.Plugin.KometaThemes.Resolving;

/// <summary>
/// Reads the episode lists animethemes.moe writes, such as <c>1-12</c>, <c>2, 4-12</c> or <c>13-</c>.
/// </summary>
/// <remarks>
/// Of the 5,032 anime with themes, 485 have a list without an end: the theme goes on until the anime
/// finishes. Until 2.2 those parts were dropped, so "1, 3-" read as episode 1 alone and a theme listed
/// for "13-" had no episodes at all.
/// </remarks>
public static partial class EpisodeRangeParser
{
    private static readonly char[] Separators = [',', ';', '&'];

    /// <summary>
    /// Parses an episode list. Parts that are not a number or a range are skipped.
    /// </summary>
    /// <param name="episodes">The list.</param>
    /// <returns>The ranges, in their written order, without duplicates.</returns>
    public static IReadOnlyList<EpisodeRange> Parse(string? episodes)
    {
        if (string.IsNullOrWhiteSpace(episodes))
        {
            return [];
        }

        // "1-13. 15" is a comma typed as a full stop.
        return episodes.Replace(". ", ", ", StringComparison.Ordinal)
            .Split(Separators, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Select(ParsePart)
            .OfType<EpisodeRange>()
            .Distinct()
            .ToList();
    }

    private static EpisodeRange? ParsePart(string part)
    {
        var match = RangeRegex().Match(part);
        if (!match.Success)
        {
            return null;
        }

        var first = Number(match.Groups["first"].Value);
        var last = Number(match.Groups["last"].Value);
        if (!match.Groups["dash"].Success)
        {
            return first is { } only ? new EpisodeRange(only, only) : null;
        }

        // "??-12" starts at an episode nobody noted: the first is the best guess.
        var start = first ?? 1;
        if (last is { } end)
        {
            return new EpisodeRange(start, Math.Max(start, end));
        }

        return first == null ? null : new EpisodeRange(start, start, Open: true);
    }

    private static int? Number(string text)
        => int.TryParse(text, NumberStyles.None, CultureInfo.InvariantCulture, out var number) ? number : null;

    [GeneratedRegex(@"^(?<first>\d{1,4}|\?+)(?:\s*(?<dash>[-–])\s*(?<last>\d{1,4}|\?+)?)?$", RegexOptions.CultureInvariant)]
    private static partial Regex RangeRegex();
}

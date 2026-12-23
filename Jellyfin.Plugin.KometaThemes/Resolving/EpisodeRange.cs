using System;

namespace Jellyfin.Plugin.KometaThemes.Resolving;

/// <summary>
/// Episodes a theme version is listed for, such as 2 to 12.
/// </summary>
/// <param name="StartEpisode">First episode.</param>
/// <param name="EndEpisode">Last episode; the first when the range is a single episode or has no end.</param>
/// <param name="Open">Whether the theme goes on to an episode the list does not name, as in <c>13-</c>.</param>
public sealed record EpisodeRange(int StartEpisode, int EndEpisode, bool Open = false)
{
    /// <summary>
    /// Tells whether any episode of the range is in a window.
    /// </summary>
    /// <param name="window">The window.</param>
    /// <returns>True when they share an episode.</returns>
    public bool Overlaps(EpisodeWindow window)
    {
        ArgumentNullException.ThrowIfNull(window);
        return StartEpisode <= window.Last && (Open || EndEpisode >= window.First);
    }
}

/// <summary>
/// The episodes of one anime entry that a library season holds, when several seasons share the
/// entry: TVDB splits Black Clover's 170 episodes into four seasons, animethemes.moe lists one anime.
/// </summary>
/// <param name="First">First episode of the entry in the season.</param>
/// <param name="Last">Last episode of the entry in the season.</param>
public sealed record EpisodeWindow(int First, int Last);

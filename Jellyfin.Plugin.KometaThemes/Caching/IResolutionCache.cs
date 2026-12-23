using Jellyfin.Plugin.KometaThemes.Models;

namespace Jellyfin.Plugin.KometaThemes.Caching;

/// <summary>
/// Remembers lookups against animethemes.moe and AniList between checks.
/// </summary>
public interface IResolutionCache
{
    /// <summary>
    /// Looks up anime stored under a key.
    /// </summary>
    /// <param name="key">Cache key.</param>
    /// <param name="result">The anime, or null for a remembered "not found".</param>
    /// <returns>Whether the key was cached and fresh.</returns>
    bool TryGet(string key, out Anime[]? result);

    /// <summary>Stores anime found for a key.</summary>
    /// <param name="key">Cache key.</param>
    /// <param name="anime">The anime.</param>
    void SetPositive(string key, Anime[] anime);

    /// <summary>Remembers that a key found nothing.</summary>
    /// <param name="key">Cache key.</param>
    void SetNegative(string key);

    /// <summary>
    /// Looks up a text value, such as a serialized AniList chain.
    /// </summary>
    /// <param name="key">Cache key.</param>
    /// <param name="value">The value.</param>
    /// <returns>Whether the key was cached and fresh.</returns>
    bool TryGetText(string key, out string? value);

    /// <summary>Stores a text value.</summary>
    /// <param name="key">Cache key.</param>
    /// <param name="value">The value.</param>
    /// <param name="keep">Whether the entry never expires: only clearing the cache removes it.</param>
    void SetText(string key, string value, bool keep = false);

    /// <summary>Forgets one key.</summary>
    /// <param name="key">Cache key.</param>
    void Remove(string key);

    /// <summary>Forgets every key that starts with a prefix.</summary>
    /// <param name="prefix">The prefix, such as <c>title:</c>.</param>
    void RemoveByPrefix(string prefix);

    /// <summary>Forgets everything.</summary>
    void Clear();
}

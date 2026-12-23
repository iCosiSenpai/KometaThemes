using System;
using System.Net;
using System.Net.Http;
using System.Text.Json.Serialization;
using Jellyfin.Plugin.KometaThemes.Http;

namespace Jellyfin.Plugin.KometaThemes.AnimeThemes;

/// <summary>
/// Whether animethemes.moe answers, for the page.
/// </summary>
/// <param name="State"><c>unknown</c> until the first request, then <c>ok</c> or <c>down</c>.</param>
/// <param name="SinceUtc">When it stopped answering, while it is down.</param>
/// <param name="LastSuccessUtc">When it last answered since Jellyfin started.</param>
/// <param name="Error">What went wrong, in words the owner can read.</param>
/// <param name="NeedsUpdate">Whether the answer looks like a changed API, which only a plugin update fixes.</param>
public sealed record SourceStatus(
    [property: JsonPropertyName("state")] string State,
    [property: JsonPropertyName("sinceUtc")] DateTime? SinceUtc,
    [property: JsonPropertyName("lastSuccessUtc")] DateTime? LastSuccessUtc,
    [property: JsonPropertyName("error")] string? Error,
    [property: JsonPropertyName("needsUpdate")] bool NeedsUpdate);

/// <summary>
/// Remembers how the latest requests to animethemes.moe went.
/// </summary>
/// <remarks>
/// When animethemes.moe retired its REST API in November 2026, every check of 2.1 failed, wrote
/// "Checked 179 anime: 0 file(s) downloaded, 0 need attention" and looked healthy for weeks. The page
/// and the check now read this instead of guessing from the absence of errors.
/// </remarks>
public sealed class SourceHealth
{
    private readonly object _gate = new();
    private DateTime? _lastSuccessUtc;
    private DateTime? _failingSinceUtc;
    private string? _error;
    private bool _needsUpdate;
    private int _failures;

    /// <summary>Gets the current status.</summary>
    public SourceStatus Status
    {
        get
        {
            lock (_gate)
            {
                var state = _failingSinceUtc != null ? "down" : _lastSuccessUtc != null ? "ok" : "unknown";
                return new SourceStatus(state, _failingSinceUtc, _lastSuccessUtc, _error, _needsUpdate);
            }
        }
    }

    /// <summary>Gets how many requests in a row went unanswered. Each one already includes its retries.</summary>
    public int ConsecutiveFailures
    {
        get
        {
            lock (_gate)
            {
                return _failures;
            }
        }
    }

    /// <summary>
    /// Records an answered request.
    /// </summary>
    public void Succeeded()
    {
        lock (_gate)
        {
            _lastSuccessUtc = DateTime.UtcNow;
            _failingSinceUtc = null;
            _error = null;
            _needsUpdate = false;
            _failures = 0;
        }
    }

    /// <summary>
    /// Records an unanswered request.
    /// </summary>
    /// <param name="exception">What happened.</param>
    public void Failed(HttpRequestException exception)
    {
        ArgumentNullException.ThrowIfNull(exception);
        lock (_gate)
        {
            _failingSinceUtc ??= DateTime.UtcNow;
            _error = exception.Message.TrimEnd('.');
            _needsUpdate = LooksLikeAChangedApi(exception);
            _failures++;
        }
    }

    /// <summary>
    /// Tells a changed or retired API from a passing outage.
    /// </summary>
    /// <param name="exception">What happened.</param>
    /// <returns>True when trying again later cannot help.</returns>
    internal static bool LooksLikeAChangedApi(HttpRequestException exception)
        => exception is GraphQlRejectedException
            || exception.StatusCode is HttpStatusCode.BadRequest or HttpStatusCode.NotFound or HttpStatusCode.Gone or HttpStatusCode.MethodNotAllowed;
}

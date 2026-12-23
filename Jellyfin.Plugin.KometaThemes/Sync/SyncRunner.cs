using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using Jellyfin.Plugin.KometaThemes.AnimeThemes;
using Jellyfin.Plugin.KometaThemes.Configuration;
using Jellyfin.Plugin.KometaThemes.Library;
using Jellyfin.Plugin.KometaThemes.Resolving;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.KometaThemes.Sync;

/// <summary>
/// animethemes.moe did not answer, so the check could not go on.
/// </summary>
public sealed class SourceUnavailableException : Exception
{
    /// <summary>
    /// Initializes a new instance of the <see cref="SourceUnavailableException"/> class.
    /// </summary>
    public SourceUnavailableException()
    {
    }

    /// <summary>
    /// Initializes a new instance of the <see cref="SourceUnavailableException"/> class.
    /// </summary>
    /// <param name="message">What happened, for the owner.</param>
    public SourceUnavailableException(string message)
        : base(message)
    {
    }

    /// <summary>
    /// Initializes a new instance of the <see cref="SourceUnavailableException"/> class.
    /// </summary>
    /// <param name="message">What happened, for the owner.</param>
    /// <param name="innerException">The cause.</param>
    public SourceUnavailableException(string message, Exception innerException)
        : base(message, innerException)
    {
    }
}

/// <summary>
/// Runs the full check: every managed series and movie, one at a time.
/// </summary>
/// <remarks>
/// A check that cannot reach animethemes.moe fails, and says so: in Activity, on the page and in
/// Jellyfin's task list. Up to 2.1 it went through every anime, changed nothing and reported success.
/// </remarks>
public sealed class SyncRunner : IDisposable
{
    private const int ResolveBatch = 50;

    /// <summary>Unanswered requests in a row, each already retried, after which the check gives up.</summary>
    private const int MaxFailuresInARow = 3;

    private readonly AnimeThemesClient _client;
    private readonly SourceHealth _health;
    private readonly LibraryScope _scope;
    private readonly AnimeResolver _resolver;
    private readonly ItemProcessor _processor;
    private readonly FailedItemsStore _problems;
    private readonly ActivityLog _activity;
    private readonly LibraryIndex _index;
    private readonly ILogger<SyncRunner> _logger;
    private readonly object _gate = new();
    private CancellationTokenSource? _current;
    private SyncStatus _status = SyncStatus.Idle;

    /// <summary>
    /// Initializes a new instance of the <see cref="SyncRunner"/> class.
    /// </summary>
    /// <param name="client">animethemes.moe client.</param>
    /// <param name="health">How animethemes.moe is answering.</param>
    /// <param name="scope">Library scope.</param>
    /// <param name="resolver">Anime resolver.</param>
    /// <param name="processor">Item processor.</param>
    /// <param name="problems">Problem store.</param>
    /// <param name="activity">Activity list.</param>
    /// <param name="index">Library index.</param>
    /// <param name="logger">Logger.</param>
    public SyncRunner(
        AnimeThemesClient client,
        SourceHealth health,
        LibraryScope scope,
        AnimeResolver resolver,
        ItemProcessor processor,
        FailedItemsStore problems,
        ActivityLog activity,
        LibraryIndex index,
        ILogger<SyncRunner> logger)
    {
        _client = client;
        _health = health;
        _scope = scope;
        _resolver = resolver;
        _processor = processor;
        _problems = problems;
        _activity = activity;
        _index = index;
        _logger = logger;
    }

    /// <summary>Gets the current status.</summary>
    public SyncStatus Status
    {
        get
        {
            lock (_gate)
            {
                return _status;
            }
        }
    }

    /// <summary>
    /// Starts a check in the background.
    /// </summary>
    /// <param name="retryProblems">Whether items waiting after a failure are tried now as well.</param>
    /// <returns>False when a check is already running.</returns>
    public bool TryStart(bool retryProblems)
    {
        lock (_gate)
        {
            if (_current != null)
            {
                return false;
            }

            _current = new CancellationTokenSource();
            _status = Starting("manual");
        }

        var token = _current.Token;
        _ = Task.Run(async () =>
        {
            try
            {
                await RunOwnedAsync("manual", retryProblems, null, token).ConfigureAwait(false);
            }
            catch (OperationCanceledException)
            {
                _logger.LogInformation("KometaThemes check cancelled");
            }
            catch (SourceUnavailableException)
            {
                // Logged where it happened, and shown on the page.
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "KometaThemes check failed");
            }
        });

        return true;
    }

    /// <summary>
    /// Runs a check and waits for it; used by the scheduled task.
    /// </summary>
    /// <param name="progress">Progress for Jellyfin's task list.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>A task.</returns>
    public async Task RunScheduledAsync(IProgress<double> progress, CancellationToken cancellationToken)
    {
        CancellationTokenSource linked;
        lock (_gate)
        {
            if (_current != null)
            {
                _logger.LogInformation("A KometaThemes check is already running; the scheduled one is skipped");
                return;
            }

            linked = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            _current = linked;
            _status = Starting("schedule");
        }

        await RunOwnedAsync("schedule", false, progress, linked.Token).ConfigureAwait(false);
    }

    /// <summary>
    /// Asks the running check to stop after the current anime.
    /// </summary>
    /// <returns>False when no check is running.</returns>
    public bool Cancel()
    {
        lock (_gate)
        {
            if (_current == null)
            {
                return false;
            }

            _current.Cancel();
            return true;
        }
    }

    /// <inheritdoc />
    public void Dispose()
    {
        lock (_gate)
        {
            _current?.Cancel();
            _current?.Dispose();
            _current = null;
        }
    }

    // Set together with the lock on the check: whoever started it reads "running" at once.
    private static SyncStatus Starting(string trigger)
        => new(true, "connecting", trigger, 0, 0, 0, 0, null, DateTime.UtcNow, null, null);

    private async Task RunOwnedAsync(string trigger, bool retryProblems, IProgress<double>? progress, CancellationToken cancellationToken)
    {
        var started = Status.StartedUtc;
        var downloaded = 0;
        var problems = 0;
        var unavailable = 0;
        var done = 0;
        var message = string.Empty;
        var outcome = "failed";
        try
        {
            var config = Plugin.Instance?.Configuration ?? new PluginConfiguration();
            try
            {
                await _client.PingAsync(cancellationToken).ConfigureAwait(false);
            }
            catch (HttpRequestException ex)
            {
                throw new SourceUnavailableException(DescribeOutage(0), ex);
            }

            if (retryProblems)
            {
                _problems.ResetSchedules();
            }

            var skipped = config.GetSkippedIds();
            var now = DateTime.UtcNow;
            var items = _scope.GetItems(config)
                .Where(item => !skipped.Contains(item.Id) && _problems.IsDue(item, now))
                .ToList();

            SetStatus(new SyncStatus(true, "matching", trigger, items.Count, 0, 0, 0, null, started, null, null));
            _logger.LogInformation("KometaThemes check started ({Trigger}): {Count} anime", trigger, items.Count);

            foreach (var batch in items.Chunk(ResolveBatch))
            {
                cancellationToken.ThrowIfCancellationRequested();
                SetStatus(Status with { Phase = "matching", Current = null });
                var resolutions = await _resolver.ResolveAsync(batch, config, cancellationToken).ConfigureAwait(false);

                foreach (var item in batch)
                {
                    cancellationToken.ThrowIfCancellationRequested();
                    SetStatus(Status with { Phase = "downloading", Current = item.Name });
                    try
                    {
                        var report = await _processor.ProcessAsync(item, resolutions[item.Id], config, false, cancellationToken).ConfigureAwait(false);
                        downloaded += report.Downloaded;
                        unavailable += report.Unavailable ? 1 : 0;
                        if (report.NeedsAttention)
                        {
                            problems++;
                        }
                    }
                    catch (OperationCanceledException)
                    {
                        throw;
                    }
                    catch (Exception ex)
                    {
                        problems++;
                        _logger.LogError(ex, "Could not process {Name}", item.Name);
                        _problems.Record(item, ProblemKind.DownloadFailed, ex.Message);
                    }

                    done++;
                    progress?.Report(items.Count == 0 ? 100 : 100.0 * done / items.Count);
                    SetStatus(Status with { Done = done, Downloaded = downloaded, Failed = problems });
                    if (_health.ConsecutiveFailures >= MaxFailuresInARow)
                    {
                        throw new SourceUnavailableException(DescribeOutage(done - unavailable));
                    }
                }
            }

            message = Summarize(done - unavailable, downloaded, problems, unavailable);
            outcome = "done";
            _activity.Add(ActivityKind.Checked, null, null, message);
            Plugin.MutateConfiguration(c =>
            {
                c.LastFullSyncUtc = DateTime.UtcNow;
                c.LastSyncSummary = message;
            });
        }
        catch (OperationCanceledException)
        {
            message = string.Create(CultureInfo.InvariantCulture, $"Stopped after {done} anime");
            outcome = "stopped";
            throw;
        }
        catch (SourceUnavailableException ex)
        {
            message = ex.Message;
            _logger.LogWarning("KometaThemes check stopped: {Reason}", message);
            _activity.Add(ActivityKind.Failed, null, null, message);
            throw;
        }
        catch (Exception ex)
        {
            message = "The check stopped: " + ex.Message;
            _activity.Add(ActivityKind.Failed, null, null, message);
            throw;
        }
        finally
        {
            _index.Invalidate();
            lock (_gate)
            {
                _status = _status with { Running = false, Phase = "idle", Current = null, FinishedUtc = DateTime.UtcNow, Message = message, Outcome = outcome };
                _current?.Dispose();
                _current = null;
            }

            progress?.Report(100);
        }
    }

    /// <summary>
    /// Sums a finished check up in one line.
    /// </summary>
    /// <param name="done">Anime looked up.</param>
    /// <param name="downloaded">Files downloaded.</param>
    /// <param name="problems">Anime with a problem.</param>
    /// <param name="unavailable">Anime left out because animethemes.moe did not answer for them.</param>
    /// <returns>The line.</returns>
    internal static string Summarize(int done, int downloaded, int problems, int unavailable)
    {
        var parts = new List<string>
        {
            downloaded switch { 0 => "nothing new to download", 1 => "1 file downloaded", _ => string.Create(CultureInfo.InvariantCulture, $"{downloaded} files downloaded") }
        };
        if (problems > 0)
        {
            parts.Add(string.Create(CultureInfo.InvariantCulture, $"{problems} {(problems == 1 ? "needs" : "need")} attention"));
        }

        if (unavailable > 0)
        {
            parts.Add(string.Create(CultureInfo.InvariantCulture, $"{unavailable} skipped because animethemes.moe did not answer"));
        }

        return string.Create(CultureInfo.InvariantCulture, $"Checked {done} anime: ") + string.Join(", ", parts);
    }

    private string DescribeOutage(int done)
    {
        var status = _health.Status;
        var advice = status.NeedsUpdate
            ? "Its API seems to have changed: look for a KometaThemes update"
            : "Your files are untouched, and the next check tries again";
        return done > 0
            ? string.Create(CultureInfo.InvariantCulture, $"Stopped after {done} anime: animethemes.moe no longer answers ({status.Error}). {advice}.")
            : $"animethemes.moe could not be reached ({status.Error}). {advice}.";
    }

    private void SetStatus(SyncStatus status)
    {
        lock (_gate)
        {
            _status = status;
        }
    }
}

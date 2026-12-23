using System;
using System.IO;
using System.Net.Http;
using System.Text.Json;
using System.Text.Json.Serialization;
using Jellyfin.Plugin.KometaThemes.AnimeThemes;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Jellyfin.Plugin.KometaThemes.Api;

/// <summary>
/// Base of the plugin's controllers: camelCase JSON regardless of the server's own naming policy, and
/// errors as <c>{ "error": "..." }</c> with a sentence the page can show as it is.
/// </summary>
[KometaErrors]
public abstract class KometaControllerBase : ControllerBase
{
    /// <summary>JSON options of every plugin response.</summary>
    internal static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() },
        DefaultIgnoreCondition = JsonIgnoreCondition.Never,
    };

    /// <summary>
    /// Returns a value as camelCase JSON.
    /// </summary>
    /// <param name="value">The value.</param>
    /// <returns>The result.</returns>
    protected JsonResult Json(object? value) => new(value, JsonOptions);

    /// <summary>
    /// Returns an error the page shows to the owner.
    /// </summary>
    /// <param name="status">HTTP status.</param>
    /// <param name="message">A sentence that says what went wrong and what to do.</param>
    /// <returns>The result.</returns>
    protected JsonResult Error(int status, string message) => new(new { error = message }, JsonOptions) { StatusCode = status };
}

/// <summary>
/// Turns the failures any action can meet into an answer the page can show. Without it a folder Jellyfin
/// may not read, or an outage, came back as an empty error 500.
/// </summary>
[AttributeUsage(AttributeTargets.Class)]
public sealed class KometaErrorsAttribute : ExceptionFilterAttribute
{
    /// <inheritdoc />
    public override void OnException(ExceptionContext context)
    {
        ArgumentNullException.ThrowIfNull(context);
        var (status, message) = context.Exception switch
        {
            HttpRequestException ex when SourceHealth.LooksLikeAChangedApi(ex)
                => (StatusCodes.Status502BadGateway, "animethemes.moe refused the request: its API seems to have changed. Look for a KometaThemes update."),
            HttpRequestException => (StatusCodes.Status502BadGateway, "animethemes.moe could not be reached. Try again in a moment."),
            UnauthorizedAccessException ex => (StatusCodes.Status500InternalServerError, "Jellyfin has no permission for that file or folder: " + ex.Message),
            IOException ex => (StatusCodes.Status500InternalServerError, "The disk could not be read or written: " + ex.Message),
            _ => (0, string.Empty),
        };
        if (status == 0)
        {
            return;
        }

        context.HttpContext.RequestServices.GetService<ILoggerFactory>()?.CreateLogger<KometaErrorsAttribute>()
            .LogWarning(context.Exception, "{Path} failed", context.HttpContext.Request.Path);
        context.Result = new JsonResult(new { error = message }, KometaControllerBase.JsonOptions) { StatusCode = status };
        context.ExceptionHandled = true;
    }
}

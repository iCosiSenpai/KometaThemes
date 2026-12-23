using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading;
using System.Threading.Tasks;

namespace Jellyfin.Plugin.KometaThemes.Http;

/// <summary>
/// The server understood the request and refused it: the query no longer fits its schema.
/// </summary>
/// <remarks>
/// It derives from <see cref="HttpRequestException"/> so a caller that only knows outages treats it as
/// one: whatever the reason, nothing was learned about the anime and nothing may change on disk.
/// </remarks>
public sealed class GraphQlRejectedException : HttpRequestException
{
    /// <summary>
    /// Initializes a new instance of the <see cref="GraphQlRejectedException"/> class.
    /// </summary>
    public GraphQlRejectedException()
    {
    }

    /// <summary>
    /// Initializes a new instance of the <see cref="GraphQlRejectedException"/> class.
    /// </summary>
    /// <param name="message">What the server said.</param>
    public GraphQlRejectedException(string message)
        : base(message)
    {
    }

    /// <summary>
    /// Initializes a new instance of the <see cref="GraphQlRejectedException"/> class.
    /// </summary>
    /// <param name="message">What the server said.</param>
    /// <param name="innerException">The cause.</param>
    public GraphQlRejectedException(string message, Exception innerException)
        : base(message, innerException)
    {
    }
}

/// <summary>
/// Answer of a GraphQL service.
/// </summary>
/// <typeparam name="T">Shape of the data.</typeparam>
/// <param name="Status">HTTP status.</param>
/// <param name="Data">The data, or null.</param>
/// <param name="Errors">Messages of the errors array, in order.</param>
internal sealed record GraphQlAnswer<T>(HttpStatusCode Status, T? Data, IReadOnlyList<string> Errors)
    where T : class;

/// <summary>
/// GraphQL over HTTP, for animethemes.moe and AniList.
/// </summary>
/// <remarks>
/// Every way a request can go unanswered ends in <see cref="HttpRequestException"/>. The time limits
/// are the retry handler's, which also reads the body: until 2.2 a body that stalled after its headers
/// had no limit at all and could hold a check forever.
/// </remarks>
internal static class GraphQl
{
    private static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web);

    /// <summary>
    /// Sends a query.
    /// </summary>
    /// <typeparam name="T">Shape of the data.</typeparam>
    /// <param name="client">HTTP client whose base address is the endpoint.</param>
    /// <param name="service">Service name, for messages.</param>
    /// <param name="query">GraphQL document.</param>
    /// <param name="variables">Its variables.</param>
    /// <param name="cancellationToken">Cancellation token.</param>
    /// <returns>The answer, whatever its status: services report "not found" in different ways.</returns>
    /// <exception cref="HttpRequestException">There was no answer, or a successful one that cannot be read.</exception>
    public static async Task<GraphQlAnswer<T>> AskAsync<T>(HttpClient client, string service, string query, object variables, CancellationToken cancellationToken)
        where T : class
    {
        // Bytes, not a stream: the retry handler may send the same content again.
        using var content = new ByteArrayContent(JsonSerializer.SerializeToUtf8Bytes(new Request(query, variables), Options));
        content.Headers.ContentType = new MediaTypeHeaderValue("application/json");
        using var response = await client.PostAsync(string.Empty, content, cancellationToken).ConfigureAwait(false);

        try
        {
            var body = await response.Content.ReadAsByteArrayAsync(cancellationToken).ConfigureAwait(false);
            var envelope = JsonSerializer.Deserialize<Envelope<T>>(body, Options);
            var errors = (envelope?.Errors ?? []).Select(error => string.IsNullOrWhiteSpace(error.Message) ? "unspecified error" : error.Message.Trim()).ToList();
            return new GraphQlAnswer<T>(response.StatusCode, envelope?.Data, errors);
        }
        catch (JsonException ex) when (response.IsSuccessStatusCode)
        {
            throw new HttpRequestException(service + " sent a response that is not valid JSON.", ex);
        }
        catch (JsonException)
        {
            // An error page of the proxy in front of the service: the status says it all.
            return new GraphQlAnswer<T>(response.StatusCode, null, []);
        }
    }

    /// <summary>
    /// Describes an HTTP status for the owner.
    /// </summary>
    /// <param name="service">Service name.</param>
    /// <param name="status">HTTP status.</param>
    /// <returns>The exception to throw.</returns>
    public static HttpRequestException Refused(string service, HttpStatusCode status)
        => new(string.Create(CultureInfo.InvariantCulture, $"{service} answered with error {(int)status}"), null, status);

    private sealed record Request(
        [property: JsonPropertyName("query")] string Query,
        [property: JsonPropertyName("variables")] object Variables);

    private sealed record Envelope<T>(
        [property: JsonPropertyName("data")] T? Data,
        [property: JsonPropertyName("errors")] IReadOnlyList<Error>? Errors);

    private sealed record Error([property: JsonPropertyName("message")] string? Message);
}

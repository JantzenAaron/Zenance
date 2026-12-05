using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Zenance.Client.Services;

public sealed class FinanceApiException(HttpStatusCode statusCode, string message) : Exception(message)
{
    public HttpStatusCode StatusCode { get; } = statusCode;
}

public sealed class FinanceApiClient(HttpClient httpClient)
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web)
    {
        NumberHandling = JsonNumberHandling.Strict
    };

    public Task<T> GetAsync<T>(string route, CancellationToken cancellationToken = default) =>
        SendAsync<T>(HttpMethod.Get, route, null, cancellationToken);

    public Task<T> PostAsync<T>(string route, object body, CancellationToken cancellationToken = default) =>
        SendAsync<T>(HttpMethod.Post, route, body, cancellationToken);

    public Task<T> PatchAsync<T>(string route, object body, CancellationToken cancellationToken = default) =>
        SendAsync<T>(HttpMethod.Patch, route, body, cancellationToken);

    public async Task DeleteAsync(string route, CancellationToken cancellationToken = default)
    {
        using var request = new HttpRequestMessage(HttpMethod.Delete, route);
        using var response = await httpClient.SendAsync(request, cancellationToken);
        await EnsureSuccessAsync(response, cancellationToken);
    }

    private async Task<T> SendAsync<T>(HttpMethod method, string route, object? body, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(method, route);
        if (body is not null)
        {
            request.Content = JsonContent.Create(body, options: JsonOptions);
        }

        using var response = await httpClient.SendAsync(request, cancellationToken);
        await EnsureSuccessAsync(response, cancellationToken);
        return await response.Content.ReadFromJsonAsync<T>(JsonOptions, cancellationToken)
            ?? throw new JsonException("The finance API returned an empty response.");
    }

    private static async Task EnsureSuccessAsync(HttpResponseMessage response, CancellationToken cancellationToken)
    {
        if (response.IsSuccessStatusCode)
        {
            return;
        }

        string message;
        try
        {
            using var document = await JsonDocument.ParseAsync(await response.Content.ReadAsStreamAsync(cancellationToken), cancellationToken: cancellationToken);
            message = document.RootElement.TryGetProperty("error", out var error) && error.ValueKind == JsonValueKind.String
                ? error.GetString() ?? "The finance request failed."
                : "The finance request failed.";
        }
        catch (JsonException)
        {
            message = response.StatusCode switch
            {
                HttpStatusCode.Unauthorized => "Cloudflare Access could not verify your session. Refresh and sign in again.",
                HttpStatusCode.Forbidden => "Your signed-in email is not allowed by the Zenance Access policy.",
                HttpStatusCode.ServiceUnavailable => "The finance API is not configured. Check Cloudflare Pages Production variables.",
                _ => "The finance request failed. Please try again."
            };
        }

        throw new FinanceApiException(response.StatusCode, message);
    }
}

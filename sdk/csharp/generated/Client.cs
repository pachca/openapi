#nullable enable

using System;
using System.Collections.Generic;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Runtime.CompilerServices;

#pragma warning disable CS0618
#pragma warning disable CS1998
namespace Pachca.Sdk;

public class AppFunctionsService
{

    public virtual async System.Threading.Tasks.Task<ListAppFunctionsResponse> ListAppFunctionsAsync(string appId, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("App functions.listAppFunctions is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<object> ReadAppFunctionAsync(
        string appId,
        string fn,
        string? args = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("App functions.readAppFunction is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<SearchAppFunctionsResponse> SearchAppFunctionsAsync(
        string appId,
        string query,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("App functions.searchAppFunctions is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<object> CallAppFunctionAsync(
        string appId,
        string fn,
        AppFunctionCallRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("App functions.callAppFunction is not implemented");
    }
}

public sealed class AppFunctionsServiceImpl : AppFunctionsService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal AppFunctionsServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<ListAppFunctionsResponse> ListAppFunctionsAsync(string appId, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/app_functions/{appId}";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListAppFunctionsResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<object> ReadAppFunctionAsync(
        string appId,
        string fn,
        string? args = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (args != null)
            queryParts.Add($"args={Uri.EscapeDataString(args)}");
        var url = $"{_baseUrl}/app_functions/{appId}/{fn}" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<object>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<SearchAppFunctionsResponse> SearchAppFunctionsAsync(
        string appId,
        string query,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        queryParts.Add($"query={Uri.EscapeDataString(query)}");
        var url = $"{_baseUrl}/app_functions/{appId}/search" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<SearchAppFunctionsResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<object> CallAppFunctionAsync(
        string appId,
        string fn,
        AppFunctionCallRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/app_functions/{appId}/{fn}";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<object>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }
}

public class AppsService
{

    public virtual async System.Threading.Tasks.Task<ListAppsResponse> ListAppsAsync(CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.listApps is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<PachcaApp> GetAppAsync(string id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.getApp is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<AppAccess> GetAppAccessAsync(string id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.getAppAccess is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<ListAppAudiencesResponse> ListAppAudiencesAsync(string id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.listAppAudiences is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<ListAppBotsResponse> ListAppBotsAsync(string id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.listAppBots is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<ListAppConnectorsResponse> ListAppConnectorsAsync(string id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.listAppConnectors is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<ListAppFunctionContractsResponse> ListAppFunctionContractsAsync(string id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.listAppFunctionContracts is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<GetAppDependenciesResponse> GetAppDependenciesAsync(string id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.getAppDependencies is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<AppLimits> GetAppLimitsAsync(string id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.getAppLimits is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<ListAppLogsResponse> ListAppLogsAsync(
        string id,
        int? n = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.listAppLogs is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<ListAppSchedulesResponse> ListAppSchedulesAsync(string id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.listAppSchedules is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<ListAppSecretsResponse> ListAppSecretsAsync(string id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.listAppSecrets is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<AppSource> GetAppSourceAsync(string id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.getAppSource is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<SearchAppsResponse> SearchAppsAsync(string query, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.searchApps is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<PachcaApp> CreateAppAsync(AppCreateRequest request, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.createApp is not implemented");
    }

    public virtual async System.Threading.Tasks.Task CancelAppScheduleAsync(
        string id,
        string scheduleId,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.cancelAppSchedule is not implemented");
    }

    public virtual async System.Threading.Tasks.Task PauseAppScheduleAsync(
        string id,
        string scheduleId,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.pauseAppSchedule is not implemented");
    }

    public virtual async System.Threading.Tasks.Task ResumeAppScheduleAsync(
        string id,
        string scheduleId,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.resumeAppSchedule is not implemented");
    }

    public virtual async System.Threading.Tasks.Task StopAppScheduleAsync(
        string id,
        string scheduleId,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.stopAppSchedule is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<AppRelease> CreateAppVersionAsync(
        string id,
        AppVersionRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.createAppVersion is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<PachcaApp> UpdateAppAsync(
        string id,
        AppUpdateRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.updateApp is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<AppAccess> UpdateAppAccessAsync(
        string id,
        List<AppAudienceRule> rules,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.updateAppAccess is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<UpdateAppAudienceResponse> UpdateAppAudienceAsync(
        string id,
        string name,
        List<AppAudienceRule> rules,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.updateAppAudience is not implemented");
    }

    public virtual async System.Threading.Tasks.Task SetAppBotAsync(
        string id,
        string name,
        AppBotRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.setAppBot is not implemented");
    }

    public virtual async System.Threading.Tasks.Task SetAppConnectorAsync(
        string id,
        string name,
        AppConnectorRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.setAppConnector is not implemented");
    }

    public virtual async System.Threading.Tasks.Task SetAppSecretAsync(
        string id,
        string name,
        string value,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.setAppSecret is not implemented");
    }

    public virtual async System.Threading.Tasks.Task DeleteAppAsync(string id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.deleteApp is not implemented");
    }

    public virtual async System.Threading.Tasks.Task DeleteAppBotAsync(
        string id,
        string name,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.deleteAppBot is not implemented");
    }

    public virtual async System.Threading.Tasks.Task DeleteAppConnectorAsync(
        string id,
        string name,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.deleteAppConnector is not implemented");
    }

    public virtual async System.Threading.Tasks.Task DeleteAppSecretAsync(
        string id,
        string name,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Apps.deleteAppSecret is not implemented");
    }
}

public sealed class AppsServiceImpl : AppsService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal AppsServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<ListAppsResponse> ListAppsAsync(CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListAppsResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<PachcaApp> GetAppAsync(string id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<PachcaAppDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<AppAccess> GetAppAccessAsync(string id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/access";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<AppAccessDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<ListAppAudiencesResponse> ListAppAudiencesAsync(string id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/audiences";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListAppAudiencesResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<ListAppBotsResponse> ListAppBotsAsync(string id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/bots";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListAppBotsResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<ListAppConnectorsResponse> ListAppConnectorsAsync(string id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/connectors";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListAppConnectorsResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<ListAppFunctionContractsResponse> ListAppFunctionContractsAsync(string id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/contract";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListAppFunctionContractsResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<GetAppDependenciesResponse> GetAppDependenciesAsync(string id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/dependencies";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<GetAppDependenciesResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<AppLimits> GetAppLimitsAsync(string id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/limits";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<AppLimitsDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<ListAppLogsResponse> ListAppLogsAsync(
        string id,
        int? n = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (n != null)
            queryParts.Add($"n={Uri.EscapeDataString(n.Value.ToString()!)}");
        var url = $"{_baseUrl}/apps/{id}/logs" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListAppLogsResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<ListAppSchedulesResponse> ListAppSchedulesAsync(string id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/schedules";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListAppSchedulesResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<ListAppSecretsResponse> ListAppSecretsAsync(string id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/secrets";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListAppSecretsResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<AppSource> GetAppSourceAsync(string id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/source";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<AppSourceDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<SearchAppsResponse> SearchAppsAsync(string query, CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        queryParts.Add($"query={Uri.EscapeDataString(query)}");
        var url = $"{_baseUrl}/apps/search" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<SearchAppsResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<PachcaApp> CreateAppAsync(AppCreateRequest request, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 201:
                return PachcaUtils.Deserialize<PachcaAppDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task CancelAppScheduleAsync(
        string id,
        string scheduleId,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/schedules/{scheduleId}/cancel";
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task PauseAppScheduleAsync(
        string id,
        string scheduleId,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/schedules/{scheduleId}/pause";
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task ResumeAppScheduleAsync(
        string id,
        string scheduleId,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/schedules/{scheduleId}/resume";
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task StopAppScheduleAsync(
        string id,
        string scheduleId,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/schedules/{scheduleId}/stop";
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<AppRelease> CreateAppVersionAsync(
        string id,
        AppVersionRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/versions";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<AppReleaseDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<PachcaApp> UpdateAppAsync(
        string id,
        AppUpdateRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Put, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<PachcaAppDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<AppAccess> UpdateAppAccessAsync(
        string id,
        List<AppAudienceRule> rules,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/access";
        using var request = new HttpRequestMessage(HttpMethod.Put, url);
        var body = new AppAccessRequest { Rules = rules };
        request.Content = new StringContent(PachcaUtils.Serialize(body), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<AppAccessDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<UpdateAppAudienceResponse> UpdateAppAudienceAsync(
        string id,
        string name,
        List<AppAudienceRule> rules,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/audiences/{name}";
        using var request = new HttpRequestMessage(HttpMethod.Put, url);
        var body = new AppAudienceRequest { Rules = rules };
        request.Content = new StringContent(PachcaUtils.Serialize(body), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<UpdateAppAudienceResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task SetAppBotAsync(
        string id,
        string name,
        AppBotRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/bots/{name}";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Put, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task SetAppConnectorAsync(
        string id,
        string name,
        AppConnectorRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/connectors/{name}";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Put, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task SetAppSecretAsync(
        string id,
        string name,
        string value,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/secrets/{name}";
        using var request = new HttpRequestMessage(HttpMethod.Put, url);
        var body = new AppSecretRequest { Value = value };
        request.Content = new StringContent(PachcaUtils.Serialize(body), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task DeleteAppAsync(string id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task DeleteAppBotAsync(
        string id,
        string name,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/bots/{name}";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task DeleteAppConnectorAsync(
        string id,
        string name,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/connectors/{name}";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task DeleteAppSecretAsync(
        string id,
        string name,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/apps/{id}/secrets/{name}";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }
}

public class SecurityService
{

    public virtual async System.Threading.Tasks.Task<GetAuditEventsResponse> GetAuditEventsAsync(
        DateTimeOffset? startTime = null,
        DateTimeOffset? endTime = null,
        AuditEventKey? eventKey = null,
        string? actorId = null,
        string? actorType = null,
        string? entityId = null,
        string? entityType = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Security.getAuditEvents is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<AuditEvent>> GetAuditEventsAllAsync(
        DateTimeOffset? startTime = null,
        DateTimeOffset? endTime = null,
        AuditEventKey? eventKey = null,
        string? actorId = null,
        string? actorType = null,
        string? entityId = null,
        string? entityType = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Security.getAuditEventsAll is not implemented");
    }
}

public sealed class SecurityServiceImpl : SecurityService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal SecurityServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<GetAuditEventsResponse> GetAuditEventsAsync(
        DateTimeOffset? startTime = null,
        DateTimeOffset? endTime = null,
        AuditEventKey? eventKey = null,
        string? actorId = null,
        string? actorType = null,
        string? entityId = null,
        string? entityType = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (startTime != null)
            queryParts.Add($"start_time={Uri.EscapeDataString(startTime.Value.ToString("o"))}");
        if (endTime != null)
            queryParts.Add($"end_time={Uri.EscapeDataString(endTime.Value.ToString("o"))}");
        if (eventKey != null)
            queryParts.Add($"event_key={Uri.EscapeDataString(eventKey.Value.Value)}");
        if (actorId != null)
            queryParts.Add($"actor_id={Uri.EscapeDataString(actorId)}");
        if (actorType != null)
            queryParts.Add($"actor_type={Uri.EscapeDataString(actorType)}");
        if (entityId != null)
            queryParts.Add($"entity_id={Uri.EscapeDataString(entityId)}");
        if (entityType != null)
            queryParts.Add($"entity_type={Uri.EscapeDataString(entityType)}");
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        var url = $"{_baseUrl}/audit_events" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<GetAuditEventsResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<AuditEvent>> GetAuditEventsAllAsync(
        DateTimeOffset? startTime = null,
        DateTimeOffset? endTime = null,
        AuditEventKey? eventKey = null,
        string? actorId = null,
        string? actorType = null,
        string? entityId = null,
        string? entityType = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<AuditEvent>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await GetAuditEventsAsync(startTime: startTime, endTime: endTime, eventKey: eventKey, actorId: actorId, actorType: actorType, entityId: entityId, entityType: entityType, limit: limit, cursor: cursor, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext ?? true;
        }
        return items;
    }
}

public class BotsService
{

    public virtual async System.Threading.Tasks.Task<ListBotsResponse> ListBotsAsync(
        string? query = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.listBots is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<BotResponse>> ListBotsAllAsync(
        string? query = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.listBotsAll is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<BotResponse> GetBotAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.getBot is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<BotScopeCatalog> GetBotScopesAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.getBotScopes is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<ListBotTokensResponse> ListBotTokensAsync(
        int id,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.listBotTokens is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<BotAccessToken>> ListBotTokensAllAsync(
        int id,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.listBotTokensAll is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<ListCompanyBotsResponse> ListCompanyBotsAsync(
        string? query = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.listCompanyBots is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<CompanyBotResponse>> ListCompanyBotsAllAsync(
        string? query = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.listCompanyBotsAll is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<GetWebhookEventsResponse> GetWebhookEventsAsync(
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.getWebhookEvents is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<WebhookEvent>> GetWebhookEventsAllAsync(
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.getWebhookEventsAll is not implemented");
    }

    public virtual async IAsyncEnumerable<WebhookEvent> PollWebhookEventsAsync(
        int? limit = 50,
        TimeSpan? interval = null,
        DateTimeOffset? createdAfter = null,
        int maxSeenDeliveryIds = 5000,
        [EnumeratorCancellation] CancellationToken cancellationToken = default)
    {
        if (maxSeenDeliveryIds <= 0)
            throw new ArgumentOutOfRangeException(nameof(maxSeenDeliveryIds), "maxSeenDeliveryIds must be greater than 0");

        var pollInterval = interval ?? TimeSpan.FromSeconds(5);
        var effectiveCreatedAfter = createdAfter ?? DateTimeOffset.UtcNow;
        var seenIdOrder = new Queue<string>();
        var seenIds = new HashSet<string>();

        bool Remember(string id)
        {
            if (!seenIds.Add(id)) return false;
            seenIdOrder.Enqueue(id);
            while (seenIdOrder.Count > maxSeenDeliveryIds)
                seenIds.Remove(seenIdOrder.Dequeue());
            return true;
        }

        while (!cancellationToken.IsCancellationRequested)
        {
            string? cursor = null;
            var hasNext = true;
            while (hasNext && !cancellationToken.IsCancellationRequested)
            {
                var response = await GetWebhookEventsAsync(limit: limit, cursor: cursor, cancellationToken: cancellationToken).ConfigureAwait(false);
                var pageHasRecentEvents = false;
                for (var i = response.Data.Count - 1; i >= 0; i--)
                {
                    var webhookEvent = response.Data[i];
                    var matchesCreatedAfter = webhookEvent.CreatedAt >= effectiveCreatedAfter;
                    if (matchesCreatedAfter)
                        pageHasRecentEvents = true;
                    if (matchesCreatedAfter && Remember(webhookEvent.Id))
                        yield return webhookEvent;
                }
                hasNext = (response.Meta.Paginate.HasNext ?? response.Data.Count > 0) && pageHasRecentEvents;
                cursor = response.Meta.Paginate.NextPage;
            }
            await System.Threading.Tasks.Task.Delay(pollInterval, cancellationToken).ConfigureAwait(false);
        }
    }

    public virtual async IAsyncEnumerable<TPayload> PollWebhookPayloadsAsync<TPayload>(
        int? limit = 50,
        TimeSpan? interval = null,
        DateTimeOffset? createdAfter = null,
        int maxSeenDeliveryIds = 5000,
        [EnumeratorCancellation] CancellationToken cancellationToken = default)
        where TPayload : WebhookPayloadUnion
    {
        await foreach (var webhookEvent in PollWebhookEventsAsync(
            limit: limit,
            interval: interval,
            createdAfter: createdAfter,
            maxSeenDeliveryIds: maxSeenDeliveryIds,
            cancellationToken: cancellationToken))
        {
            if (webhookEvent.Payload is TPayload payload)
                yield return payload;
        }
    }

    public virtual async System.Threading.Tasks.Task<WebhookEventsStream> GetWebhookEventsStreamAsync(CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.getWebhookEventsStream is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<BotSelfTokenResponse> SelfRecreateBotTokenAsync(CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.selfRecreateBotToken is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<BotCreateResponse> CreateBotAsync(BotCreateRequest request, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.createBot is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<BotCreateResponse> RecreateBotTokenAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.recreateBotToken is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<BotResponse> RotateBotClientSecretAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.rotateBotClientSecret is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<BotAccessToken> CreateBotTokenAsync(
        int id,
        BotTokenCreateRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.createBotToken is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<BotAccessToken> ReissueBotTokenAsync(
        int id,
        long tokenId,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.reissueBotToken is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<BotSelfResponse> SelfUpdateBotWebhookAsync(BotWebhookSelfUpdateRequest request, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.selfUpdateBotWebhook is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<BotResponse> UpdateBotAsync(
        int id,
        BotUpdateRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.updateBot is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<AvatarData> UpdateBotAvatarAsync(
        int id,
        byte[] image,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.updateBotAvatar is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<BotAccessToken> UpdateBotTokenAsync(
        int id,
        long tokenId,
        BotTokenUpdateRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.updateBotToken is not implemented");
    }

    public virtual async System.Threading.Tasks.Task DeleteBotAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.deleteBot is not implemented");
    }

    public virtual async System.Threading.Tasks.Task DeleteBotAvatarAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.deleteBotAvatar is not implemented");
    }

    public virtual async System.Threading.Tasks.Task DeleteBotTokenAsync(
        int id,
        long tokenId,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.deleteBotToken is not implemented");
    }

    public virtual async System.Threading.Tasks.Task DeleteWebhookEventAsync(string id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Bots.deleteWebhookEvent is not implemented");
    }
}

public sealed class BotsServiceImpl : BotsService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal BotsServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<ListBotsResponse> ListBotsAsync(
        string? query = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (query != null)
            queryParts.Add($"query={Uri.EscapeDataString(query)}");
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        var url = $"{_baseUrl}/bots" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListBotsResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<BotResponse>> ListBotsAllAsync(
        string? query = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<BotResponse>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await ListBotsAsync(query: query, limit: limit, cursor: cursor, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext ?? true;
        }
        return items;
    }

    public override async System.Threading.Tasks.Task<BotResponse> GetBotAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/bots/{id}";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<BotResponseDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<BotScopeCatalog> GetBotScopesAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/bots/{id}/scopes";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<BotScopeCatalog>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<ListBotTokensResponse> ListBotTokensAsync(
        int id,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        var url = $"{_baseUrl}/bots/{id}/tokens" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListBotTokensResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<BotAccessToken>> ListBotTokensAllAsync(
        int id,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<BotAccessToken>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await ListBotTokensAsync(id, limit: limit, cursor: cursor, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext ?? true;
        }
        return items;
    }

    public override async System.Threading.Tasks.Task<ListCompanyBotsResponse> ListCompanyBotsAsync(
        string? query = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (query != null)
            queryParts.Add($"query={Uri.EscapeDataString(query)}");
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        var url = $"{_baseUrl}/company/bots" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListCompanyBotsResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<CompanyBotResponse>> ListCompanyBotsAllAsync(
        string? query = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<CompanyBotResponse>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await ListCompanyBotsAsync(query: query, limit: limit, cursor: cursor, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext ?? true;
        }
        return items;
    }

    public override async System.Threading.Tasks.Task<GetWebhookEventsResponse> GetWebhookEventsAsync(
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        var url = $"{_baseUrl}/webhooks/events" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<GetWebhookEventsResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<WebhookEvent>> GetWebhookEventsAllAsync(
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<WebhookEvent>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await GetWebhookEventsAsync(limit: limit, cursor: cursor, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext ?? true;
        }
        return items;
    }

    public override async System.Threading.Tasks.Task<WebhookEventsStream> GetWebhookEventsStreamAsync(CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/webhooks/events/stream";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<WebhookEventsStreamDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<BotSelfTokenResponse> SelfRecreateBotTokenAsync(CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/bot/recreate_token";
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<BotSelfTokenResponseDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<BotCreateResponse> CreateBotAsync(BotCreateRequest request, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/bots";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 201:
                return PachcaUtils.Deserialize<BotCreateResponseDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<BotCreateResponse> RecreateBotTokenAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/bots/{id}/recreate_token";
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<BotCreateResponseDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<BotResponse> RotateBotClientSecretAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/bots/{id}/rotate_client_secret";
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<BotResponseDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<BotAccessToken> CreateBotTokenAsync(
        int id,
        BotTokenCreateRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/bots/{id}/tokens";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 201:
                return PachcaUtils.Deserialize<BotAccessTokenDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<BotAccessToken> ReissueBotTokenAsync(
        int id,
        long tokenId,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/bots/{id}/tokens/{tokenId}/reissue";
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<BotAccessTokenDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<BotSelfResponse> SelfUpdateBotWebhookAsync(BotWebhookSelfUpdateRequest request, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/bot/webhook";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Put, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<BotSelfResponseDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<BotResponse> UpdateBotAsync(
        int id,
        BotUpdateRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/bots/{id}";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Put, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<BotResponseDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<AvatarData> UpdateBotAvatarAsync(
        int id,
        byte[] image,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/bots/{id}/avatar";
        using var content = new MultipartFormDataContent();
        content.Add(new ByteArrayContent(image), "image", "image");
        using var httpRequest = new HttpRequestMessage(HttpMethod.Put, url);
        httpRequest.Content = content;
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<AvatarDataDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<BotAccessToken> UpdateBotTokenAsync(
        int id,
        long tokenId,
        BotTokenUpdateRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/bots/{id}/tokens/{tokenId}";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Put, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<BotAccessTokenDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task DeleteBotAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/bots/{id}";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task DeleteBotAvatarAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/bots/{id}/avatar";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task DeleteBotTokenAsync(
        int id,
        long tokenId,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/bots/{id}/tokens/{tokenId}";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task DeleteWebhookEventAsync(string id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/webhooks/events/{id}";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }
}

public class ChatsService
{

    public virtual async System.Threading.Tasks.Task<ListChatsResponse> ListChatsAsync(
        ChatSortField? sort = null,
        SortOrder? order = null,
        ChatAvailability? availability = null,
        bool? archived = null,
        DateTimeOffset? lastMessageAtAfter = null,
        DateTimeOffset? lastMessageAtBefore = null,
        bool? personal = null,
        bool? unread = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Chats.listChats is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<Chat>> ListChatsAllAsync(
        ChatSortField? sort = null,
        SortOrder? order = null,
        ChatAvailability? availability = null,
        bool? archived = null,
        DateTimeOffset? lastMessageAtAfter = null,
        DateTimeOffset? lastMessageAtBefore = null,
        bool? personal = null,
        bool? unread = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Chats.listChatsAll is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<Chat> GetChatAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Chats.getChat is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<string> DownloadExportAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Chats.downloadExport is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<ListCompanyChatsResponse> ListCompanyChatsAsync(
        ChatActivity? activity = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Chats.listCompanyChats is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<Chat>> ListCompanyChatsAllAsync(
        ChatActivity? activity = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Chats.listCompanyChatsAll is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<CreateChatResponse> CreateChatAsync(ChatCreateRequest request, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Chats.createChat is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<ChatExport> RequestExportAsync(ExportRequest request, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Chats.requestExport is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<VideoRoomLink> CreateVideoRoomLinkAsync(VideoRoomLinkCreateRequest request, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Chats.createVideoRoomLink is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<Chat> UpdateChatAsync(
        int id,
        ChatUpdateRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Chats.updateChat is not implemented");
    }

    public virtual async System.Threading.Tasks.Task ArchiveChatAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Chats.archiveChat is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<AvatarData> UpdateChatAvatarAsync(
        int id,
        byte[] image,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Chats.updateChatAvatar is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<ChatReadPosition> MarkChatReadAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Chats.markChatRead is not implemented");
    }

    public virtual async System.Threading.Tasks.Task UnarchiveChatAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Chats.unarchiveChat is not implemented");
    }

    public virtual async System.Threading.Tasks.Task MarkChatUnreadAsync(
        int id,
        MarkChatUnreadRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Chats.markChatUnread is not implemented");
    }

    public virtual async System.Threading.Tasks.Task DeleteChatAvatarAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Chats.deleteChatAvatar is not implemented");
    }
}

public sealed class ChatsServiceImpl : ChatsService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal ChatsServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<ListChatsResponse> ListChatsAsync(
        ChatSortField? sort = null,
        SortOrder? order = null,
        ChatAvailability? availability = null,
        bool? archived = null,
        DateTimeOffset? lastMessageAtAfter = null,
        DateTimeOffset? lastMessageAtBefore = null,
        bool? personal = null,
        bool? unread = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (sort != null)
            queryParts.Add($"sort={Uri.EscapeDataString(PachcaUtils.EnumToApiString(sort.Value))}");
        if (order != null)
            queryParts.Add($"order={Uri.EscapeDataString(PachcaUtils.EnumToApiString(order.Value))}");
        if (availability != null)
            queryParts.Add($"availability={Uri.EscapeDataString(PachcaUtils.EnumToApiString(availability.Value))}");
        if (archived != null)
            queryParts.Add($"archived={Uri.EscapeDataString((archived.Value ? "true" : "false"))}");
        if (lastMessageAtAfter != null)
            queryParts.Add($"last_message_at_after={Uri.EscapeDataString(lastMessageAtAfter.Value.ToString("o"))}");
        if (lastMessageAtBefore != null)
            queryParts.Add($"last_message_at_before={Uri.EscapeDataString(lastMessageAtBefore.Value.ToString("o"))}");
        if (personal != null)
            queryParts.Add($"personal={Uri.EscapeDataString((personal.Value ? "true" : "false"))}");
        if (unread != null)
            queryParts.Add($"unread={Uri.EscapeDataString((unread.Value ? "true" : "false"))}");
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        var url = $"{_baseUrl}/chats" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListChatsResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<Chat>> ListChatsAllAsync(
        ChatSortField? sort = null,
        SortOrder? order = null,
        ChatAvailability? availability = null,
        bool? archived = null,
        DateTimeOffset? lastMessageAtAfter = null,
        DateTimeOffset? lastMessageAtBefore = null,
        bool? personal = null,
        bool? unread = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<Chat>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await ListChatsAsync(sort: sort, order: order, availability: availability, archived: archived, lastMessageAtAfter: lastMessageAtAfter, lastMessageAtBefore: lastMessageAtBefore, personal: personal, unread: unread, limit: limit, cursor: cursor, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext ?? true;
        }
        return items;
    }

    public override async System.Threading.Tasks.Task<Chat> GetChatAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/chats/{id}";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ChatDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<string> DownloadExportAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/chats/exports/{id}";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 302:
                return response.Headers.Location?.ToString()
                    ?? throw new InvalidOperationException("Missing Location header in redirect response");
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<ListCompanyChatsResponse> ListCompanyChatsAsync(
        ChatActivity? activity = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (activity != null)
            queryParts.Add($"activity={Uri.EscapeDataString(PachcaUtils.EnumToApiString(activity.Value))}");
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        var url = $"{_baseUrl}/company/chats" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListCompanyChatsResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<Chat>> ListCompanyChatsAllAsync(
        ChatActivity? activity = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<Chat>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await ListCompanyChatsAsync(activity: activity, limit: limit, cursor: cursor, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext ?? true;
        }
        return items;
    }

    public override async System.Threading.Tasks.Task<CreateChatResponse> CreateChatAsync(ChatCreateRequest request, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/chats";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 201:
                return PachcaUtils.Deserialize<CreateChatResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<ChatExport> RequestExportAsync(ExportRequest request, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/chats/exports";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Headers.TryAddWithoutValidation("Prefer", "return=representation");
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 202:
                return PachcaUtils.Deserialize<ChatExportDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<VideoRoomLink> CreateVideoRoomLinkAsync(VideoRoomLinkCreateRequest request, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/video_room_links";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 201:
                return PachcaUtils.Deserialize<VideoRoomLinkDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<Chat> UpdateChatAsync(
        int id,
        ChatUpdateRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/chats/{id}";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Put, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ChatDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task ArchiveChatAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/chats/{id}/archive";
        using var request = new HttpRequestMessage(HttpMethod.Put, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<AvatarData> UpdateChatAvatarAsync(
        int id,
        byte[] image,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/chats/{id}/avatar";
        using var content = new MultipartFormDataContent();
        content.Add(new ByteArrayContent(image), "image", "image");
        using var httpRequest = new HttpRequestMessage(HttpMethod.Put, url);
        httpRequest.Content = content;
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<AvatarDataDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<ChatReadPosition> MarkChatReadAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/chats/{id}/read";
        using var request = new HttpRequestMessage(HttpMethod.Put, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ChatReadPositionDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task UnarchiveChatAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/chats/{id}/unarchive";
        using var request = new HttpRequestMessage(HttpMethod.Put, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task MarkChatUnreadAsync(
        int id,
        MarkChatUnreadRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/chats/{id}/unread";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Put, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task DeleteChatAvatarAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/chats/{id}/avatar";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }
}

public class MembersService
{

    public virtual async System.Threading.Tasks.Task<ListMembersResponse> ListMembersAsync(
        int id,
        ChatMemberRoleFilter? role = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Members.listMembers is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<User>> ListMembersAllAsync(
        int id,
        ChatMemberRoleFilter? role = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Members.listMembersAll is not implemented");
    }

    public virtual async System.Threading.Tasks.Task AddTagsAsync(
        int id,
        List<int> groupTagIds,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Members.addTags is not implemented");
    }

    public virtual async System.Threading.Tasks.Task AddMembersAsync(
        int id,
        AddMembersRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Members.addMembers is not implemented");
    }

    public virtual async System.Threading.Tasks.Task UpdateMemberRoleAsync(
        int id,
        int userId,
        ChatMemberRole role,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Members.updateMemberRole is not implemented");
    }

    public virtual async System.Threading.Tasks.Task RemoveTagAsync(
        int id,
        int tagId,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Members.removeTag is not implemented");
    }

    public virtual async System.Threading.Tasks.Task LeaveChatAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Members.leaveChat is not implemented");
    }

    public virtual async System.Threading.Tasks.Task RemoveMemberAsync(
        int id,
        int userId,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Members.removeMember is not implemented");
    }
}

public sealed class MembersServiceImpl : MembersService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal MembersServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<ListMembersResponse> ListMembersAsync(
        int id,
        ChatMemberRoleFilter? role = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (role != null)
            queryParts.Add($"role={Uri.EscapeDataString(PachcaUtils.EnumToApiString(role.Value))}");
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        var url = $"{_baseUrl}/chats/{id}/members" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListMembersResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<User>> ListMembersAllAsync(
        int id,
        ChatMemberRoleFilter? role = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<User>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await ListMembersAsync(id, role: role, limit: limit, cursor: cursor, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext ?? true;
        }
        return items;
    }

    public override async System.Threading.Tasks.Task AddTagsAsync(
        int id,
        List<int> groupTagIds,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/chats/{id}/group_tags";
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        var body = new AddTagsRequest { GroupTagIds = groupTagIds };
        request.Content = new StringContent(PachcaUtils.Serialize(body), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task AddMembersAsync(
        int id,
        AddMembersRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/chats/{id}/members";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task UpdateMemberRoleAsync(
        int id,
        int userId,
        ChatMemberRole role,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/chats/{id}/members/{userId}";
        using var request = new HttpRequestMessage(HttpMethod.Put, url);
        var body = new UpdateMemberRoleRequest { Role = role };
        request.Content = new StringContent(PachcaUtils.Serialize(body), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task RemoveTagAsync(
        int id,
        int tagId,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/chats/{id}/group_tags/{tagId}";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task LeaveChatAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/chats/{id}/leave";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task RemoveMemberAsync(
        int id,
        int userId,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/chats/{id}/members/{userId}";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }
}

public class MessagesService
{

    public virtual async System.Threading.Tasks.Task<ListPinnedMessagesResponse> ListPinnedMessagesAsync(
        int id,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Messages.listPinnedMessages is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<Message>> ListPinnedMessagesAllAsync(
        int id,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Messages.listPinnedMessagesAll is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<GetMessageHistoryResponse> GetMessageHistoryAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Messages.getMessageHistory is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<ListChatMessagesResponse> ListChatMessagesAsync(
        int chatId,
        MessageSortField? sort = null,
        SortOrder? order = null,
        int? limit = null,
        string? cursor = null,
        int? afterMessageId = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Messages.listChatMessages is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<Message>> ListChatMessagesAllAsync(
        int chatId,
        MessageSortField? sort = null,
        SortOrder? order = null,
        int? limit = null,
        int? afterMessageId = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Messages.listChatMessagesAll is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<Message> GetMessageAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Messages.getMessage is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<Message> CreateMessageAsync(MessageCreateRequest request, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Messages.createMessage is not implemented");
    }

    public virtual async System.Threading.Tasks.Task UnfurlAsync(
        int id,
        LinkPreviewsRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Messages.unfurl is not implemented");
    }

    public virtual async System.Threading.Tasks.Task PinMessageAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Messages.pinMessage is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<Message> UpdateMessageAsync(
        int id,
        MessageUpdateRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Messages.updateMessage is not implemented");
    }

    public virtual async System.Threading.Tasks.Task DeleteMessageAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Messages.deleteMessage is not implemented");
    }

    public virtual async System.Threading.Tasks.Task UnpinMessageAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Messages.unpinMessage is not implemented");
    }
}

public sealed class MessagesServiceImpl : MessagesService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal MessagesServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<ListPinnedMessagesResponse> ListPinnedMessagesAsync(
        int id,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        var url = $"{_baseUrl}/chats/{id}/pinned_messages" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListPinnedMessagesResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<Message>> ListPinnedMessagesAllAsync(
        int id,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<Message>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await ListPinnedMessagesAsync(id, limit: limit, cursor: cursor, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext ?? true;
        }
        return items;
    }

    public override async System.Threading.Tasks.Task<GetMessageHistoryResponse> GetMessageHistoryAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/company/messages/{id}/history";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<GetMessageHistoryResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<ListChatMessagesResponse> ListChatMessagesAsync(
        int chatId,
        MessageSortField? sort = null,
        SortOrder? order = null,
        int? limit = null,
        string? cursor = null,
        int? afterMessageId = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        queryParts.Add($"chat_id={Uri.EscapeDataString(chatId.ToString()!)}");
        if (sort != null)
            queryParts.Add($"sort={Uri.EscapeDataString(PachcaUtils.EnumToApiString(sort.Value))}");
        if (order != null)
            queryParts.Add($"order={Uri.EscapeDataString(PachcaUtils.EnumToApiString(order.Value))}");
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        if (afterMessageId != null)
            queryParts.Add($"after_message_id={Uri.EscapeDataString(afterMessageId.Value.ToString()!)}");
        var url = $"{_baseUrl}/messages" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListChatMessagesResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<Message>> ListChatMessagesAllAsync(
        int chatId,
        MessageSortField? sort = null,
        SortOrder? order = null,
        int? limit = null,
        int? afterMessageId = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<Message>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await ListChatMessagesAsync(chatId: chatId, sort: sort, order: order, limit: limit, cursor: cursor, afterMessageId: afterMessageId, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext ?? true;
        }
        return items;
    }

    public override async System.Threading.Tasks.Task<Message> GetMessageAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/messages/{id}";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<MessageDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<Message> CreateMessageAsync(MessageCreateRequest request, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/messages";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 201:
                return PachcaUtils.Deserialize<MessageDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task UnfurlAsync(
        int id,
        LinkPreviewsRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/messages/{id}/link_previews";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task PinMessageAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/messages/{id}/pin";
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<Message> UpdateMessageAsync(
        int id,
        MessageUpdateRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/messages/{id}";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Put, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<MessageDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task DeleteMessageAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/messages/{id}";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task UnpinMessageAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/messages/{id}/pin";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }
}

public class CompanyService
{

    public virtual async System.Threading.Tasks.Task<Company> GetCompanyAsync(CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Company.getCompany is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<InviteLink> GetInviteLinkAsync(CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Company.getInviteLink is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<InviteLink> ReissueInviteLinkAsync(CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Company.reissueInviteLink is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<Company> UpdateCompanyAsync(CompanyUpdateRequest request, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Company.updateCompany is not implemented");
    }
}

public sealed class CompanyServiceImpl : CompanyService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal CompanyServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<Company> GetCompanyAsync(CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/company";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<CompanyDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<InviteLink> GetInviteLinkAsync(CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/company/invite_link";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<InviteLinkDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<InviteLink> ReissueInviteLinkAsync(CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/company/invite_link";
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<InviteLinkDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<Company> UpdateCompanyAsync(CompanyUpdateRequest request, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/company";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Put, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<CompanyDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }
}

public class CustomPropertiesService
{

    public virtual async System.Threading.Tasks.Task<ListPropertiesResponse> ListPropertiesAsync(SearchEntityType entityType, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Custom Properties.listProperties is not implemented");
    }
}

public sealed class CustomPropertiesServiceImpl : CustomPropertiesService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal CustomPropertiesServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<ListPropertiesResponse> ListPropertiesAsync(SearchEntityType entityType, CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        queryParts.Add($"entity_type={Uri.EscapeDataString(PachcaUtils.EnumToApiString(entityType))}");
        var url = $"{_baseUrl}/custom_properties" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListPropertiesResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }
}

public class FilesService
{

    public virtual async System.Threading.Tasks.Task<byte[]> DownloadFileAsync(
        int id,
        FileTarget? target = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Files.downloadFile is not implemented");
    }

    public virtual async System.Threading.Tasks.Task UploadFileAsync(
        string directUrl,
        FileUploadRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Files.uploadFile is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<UploadParams> GetUploadParamsAsync(CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Files.getUploadParams is not implemented");
    }
}

public sealed class FilesServiceImpl : FilesService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal FilesServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<byte[]> DownloadFileAsync(
        int id,
        FileTarget? target = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (target != null)
            queryParts.Add($"target={Uri.EscapeDataString(PachcaUtils.EnumToApiString(target.Value))}");
        var url = $"{_baseUrl}/files/{id}" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return await response.Content.ReadAsByteArrayAsync(cancellationToken).ConfigureAwait(false);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false));
        }
    }

    public override async System.Threading.Tasks.Task UploadFileAsync(
        string directUrl,
        FileUploadRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = directUrl;
        using var content = new MultipartFormDataContent();
        content.Add(new StringContent($"{request.ContentDisposition}"), "Content-Disposition");
        if (request.Acl != null)
            content.Add(new StringContent($"{request.Acl}"), "acl");
        content.Add(new StringContent($"{request.Policy}"), "policy");
        content.Add(new StringContent($"{request.XAmzCredential}"), "x-amz-credential");
        content.Add(new StringContent($"{request.XAmzAlgorithm}"), "x-amz-algorithm");
        content.Add(new StringContent($"{request.XAmzDate}"), "x-amz-date");
        content.Add(new StringContent($"{request.XAmzSignature}"), "x-amz-signature");
        content.Add(new StringContent($"{request.Key}"), "key");
        if (request.Bucket != null)
            content.Add(new StringContent($"{request.Bucket}"), "bucket");
        content.Add(new ByteArrayContent(request.File), "file", "file");
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = content;
        using var response = await PachcaUtils.SendWithRetryAsync(PachcaUtils.WithoutToken(_client), httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<UploadParams> GetUploadParamsAsync(CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/uploads";
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 201:
                return PachcaUtils.Deserialize<UploadParams>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }
}

public class DraftsService
{

    public virtual async System.Threading.Tasks.Task<ListDraftsResponse> ListDraftsAsync(
        DraftType? type = null,
        MessageEntityType? entityType = null,
        int? entityId = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Drafts.listDrafts is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<Draft>> ListDraftsAllAsync(
        DraftType? type = null,
        MessageEntityType? entityType = null,
        int? entityId = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Drafts.listDraftsAll is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<Draft> GetDraftAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Drafts.getDraft is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<Draft> CreateDraftAsync(DraftCreateRequest request, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Drafts.createDraft is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<Draft> UpdateDraftAsync(
        int id,
        DraftUpdateRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Drafts.updateDraft is not implemented");
    }

    public virtual async System.Threading.Tasks.Task DeleteDraftAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Drafts.deleteDraft is not implemented");
    }
}

public sealed class DraftsServiceImpl : DraftsService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal DraftsServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<ListDraftsResponse> ListDraftsAsync(
        DraftType? type = null,
        MessageEntityType? entityType = null,
        int? entityId = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (type != null)
            queryParts.Add($"type={Uri.EscapeDataString(PachcaUtils.EnumToApiString(type.Value))}");
        if (entityType != null)
            queryParts.Add($"entity_type={Uri.EscapeDataString(entityType.Value.Value)}");
        if (entityId != null)
            queryParts.Add($"entity_id={Uri.EscapeDataString(entityId.Value.ToString()!)}");
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        var url = $"{_baseUrl}/drafts" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListDraftsResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<Draft>> ListDraftsAllAsync(
        DraftType? type = null,
        MessageEntityType? entityType = null,
        int? entityId = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<Draft>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await ListDraftsAsync(type: type, entityType: entityType, entityId: entityId, limit: limit, cursor: cursor, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext ?? true;
        }
        return items;
    }

    public override async System.Threading.Tasks.Task<Draft> GetDraftAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/drafts/{id}";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<DraftDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<Draft> CreateDraftAsync(DraftCreateRequest request, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/drafts";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 201:
                return PachcaUtils.Deserialize<DraftDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<Draft> UpdateDraftAsync(
        int id,
        DraftUpdateRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/drafts/{id}";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Put, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<DraftDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task DeleteDraftAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/drafts/{id}";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }
}

public class GroupTagsService
{

    public virtual async System.Threading.Tasks.Task<ListTagsResponse> ListTagsAsync(
        List<string>? names = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Group tags.listTags is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<GroupTag>> ListTagsAllAsync(
        List<string>? names = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Group tags.listTagsAll is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<GroupTag> GetTagAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Group tags.getTag is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<GetTagUsersResponse> GetTagUsersAsync(
        int id,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Group tags.getTagUsers is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<User>> GetTagUsersAllAsync(
        int id,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Group tags.getTagUsersAll is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<GroupTag> CreateTagAsync(GroupTagRequest request, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Group tags.createTag is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<GroupTag> UpdateTagAsync(
        int id,
        GroupTagRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Group tags.updateTag is not implemented");
    }

    public virtual async System.Threading.Tasks.Task DeleteTagAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Group tags.deleteTag is not implemented");
    }
}

public sealed class GroupTagsServiceImpl : GroupTagsService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal GroupTagsServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<ListTagsResponse> ListTagsAsync(
        List<string>? names = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (names != null)
            foreach (var item in names)
                queryParts.Add($"names[]={Uri.EscapeDataString(item.ToString()!)}");
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        var url = $"{_baseUrl}/group_tags" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListTagsResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<GroupTag>> ListTagsAllAsync(
        List<string>? names = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<GroupTag>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await ListTagsAsync(names: names, limit: limit, cursor: cursor, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext ?? true;
        }
        return items;
    }

    public override async System.Threading.Tasks.Task<GroupTag> GetTagAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/group_tags/{id}";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<GroupTagDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<GetTagUsersResponse> GetTagUsersAsync(
        int id,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        var url = $"{_baseUrl}/group_tags/{id}/users" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<GetTagUsersResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<User>> GetTagUsersAllAsync(
        int id,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<User>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await GetTagUsersAsync(id, limit: limit, cursor: cursor, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext ?? true;
        }
        return items;
    }

    public override async System.Threading.Tasks.Task<GroupTag> CreateTagAsync(GroupTagRequest request, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/group_tags";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 201:
                return PachcaUtils.Deserialize<GroupTagDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<GroupTag> UpdateTagAsync(
        int id,
        GroupTagRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/group_tags/{id}";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Put, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<GroupTagDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task DeleteTagAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/group_tags/{id}";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }
}

public class ImportantMessagesService
{

    public virtual async System.Threading.Tasks.Task<ListImportantMessagesResponse> ListImportantMessagesAsync(
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Important messages.listImportantMessages is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<Message>> ListImportantMessagesAllAsync(
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Important messages.listImportantMessagesAll is not implemented");
    }

    public virtual async System.Threading.Tasks.Task AddMessageToImportantAsync(int messageId, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Important messages.addMessageToImportant is not implemented");
    }

    public virtual async System.Threading.Tasks.Task RemoveMessageFromImportantAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Important messages.removeMessageFromImportant is not implemented");
    }
}

public sealed class ImportantMessagesServiceImpl : ImportantMessagesService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal ImportantMessagesServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<ListImportantMessagesResponse> ListImportantMessagesAsync(
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        var url = $"{_baseUrl}/important_messages" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListImportantMessagesResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<Message>> ListImportantMessagesAllAsync(
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<Message>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await ListImportantMessagesAsync(limit: limit, cursor: cursor, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext ?? true;
        }
        return items;
    }

    public override async System.Threading.Tasks.Task AddMessageToImportantAsync(int messageId, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/important_messages";
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        var body = new ImportantMessageRequest { MessageId = messageId };
        request.Content = new StringContent(PachcaUtils.Serialize(body), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task RemoveMessageFromImportantAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/important_messages/{id}";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }
}

public class ReactionsService
{

    public virtual async System.Threading.Tasks.Task<ListReactionsResponse> ListReactionsAsync(
        int id,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Reactions.listReactions is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<Reaction>> ListReactionsAllAsync(
        int id,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Reactions.listReactionsAll is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<Reaction> AddReactionAsync(
        int id,
        ReactionRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Reactions.addReaction is not implemented");
    }

    public virtual async System.Threading.Tasks.Task RemoveReactionAsync(
        int id,
        string? code = null,
        string? name = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Reactions.removeReaction is not implemented");
    }
}

public sealed class ReactionsServiceImpl : ReactionsService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal ReactionsServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<ListReactionsResponse> ListReactionsAsync(
        int id,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        var url = $"{_baseUrl}/messages/{id}/reactions" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListReactionsResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<Reaction>> ListReactionsAllAsync(
        int id,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<Reaction>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await ListReactionsAsync(id, limit: limit, cursor: cursor, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext ?? true;
        }
        return items;
    }

    public override async System.Threading.Tasks.Task<Reaction> AddReactionAsync(
        int id,
        ReactionRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/messages/{id}/reactions";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 201:
                return PachcaUtils.Deserialize<Reaction>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task RemoveReactionAsync(
        int id,
        string? code = null,
        string? name = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (code != null)
            queryParts.Add($"code={Uri.EscapeDataString(code)}");
        if (name != null)
            queryParts.Add($"name={Uri.EscapeDataString(name)}");
        var url = $"{_baseUrl}/messages/{id}/reactions" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }
}

public class ReadMembersService
{

    public virtual async System.Threading.Tasks.Task<ListReadMembersResponse> ListReadMembersAsync(
        int id,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Read members.listReadMembers is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<int>> ListReadMembersAllAsync(
        int id,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Read members.listReadMembersAll is not implemented");
    }
}

public sealed class ReadMembersServiceImpl : ReadMembersService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal ReadMembersServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<ListReadMembersResponse> ListReadMembersAsync(
        int id,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        var url = $"{_baseUrl}/messages/{id}/read_member_ids" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListReadMembersResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<int>> ListReadMembersAllAsync(
        int id,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<int>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await ListReadMembersAsync(id, limit: limit, cursor: cursor, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext ?? true;
        }
        return items;
    }
}

public class ThreadsService
{

    public virtual async System.Threading.Tasks.Task<ListThreadsResponse> ListThreadsAsync(
        DateTimeOffset? lastMessageAtAfter = null,
        DateTimeOffset? lastMessageAtBefore = null,
        bool? unread = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Threads.listThreads is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<Pachca.Sdk.Thread>> ListThreadsAllAsync(
        DateTimeOffset? lastMessageAtAfter = null,
        DateTimeOffset? lastMessageAtBefore = null,
        bool? unread = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Threads.listThreadsAll is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<Pachca.Sdk.Thread> GetThreadAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Threads.getThread is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<Pachca.Sdk.Thread> CreateThreadAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Threads.createThread is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<Pachca.Sdk.Thread> CreateStandaloneThreadAsync(CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Threads.createStandaloneThread is not implemented");
    }
}

public sealed class ThreadsServiceImpl : ThreadsService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal ThreadsServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<ListThreadsResponse> ListThreadsAsync(
        DateTimeOffset? lastMessageAtAfter = null,
        DateTimeOffset? lastMessageAtBefore = null,
        bool? unread = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (lastMessageAtAfter != null)
            queryParts.Add($"last_message_at_after={Uri.EscapeDataString(lastMessageAtAfter.Value.ToString("o"))}");
        if (lastMessageAtBefore != null)
            queryParts.Add($"last_message_at_before={Uri.EscapeDataString(lastMessageAtBefore.Value.ToString("o"))}");
        if (unread != null)
            queryParts.Add($"unread={Uri.EscapeDataString((unread.Value ? "true" : "false"))}");
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        var url = $"{_baseUrl}/threads" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListThreadsResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<Pachca.Sdk.Thread>> ListThreadsAllAsync(
        DateTimeOffset? lastMessageAtAfter = null,
        DateTimeOffset? lastMessageAtBefore = null,
        bool? unread = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<Pachca.Sdk.Thread>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await ListThreadsAsync(lastMessageAtAfter: lastMessageAtAfter, lastMessageAtBefore: lastMessageAtBefore, unread: unread, limit: limit, cursor: cursor, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext ?? true;
        }
        return items;
    }

    public override async System.Threading.Tasks.Task<Pachca.Sdk.Thread> GetThreadAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/threads/{id}";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<Pachca.Sdk.ThreadDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<Pachca.Sdk.Thread> CreateThreadAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/messages/{id}/thread";
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 201:
                return PachcaUtils.Deserialize<Pachca.Sdk.ThreadDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<Pachca.Sdk.Thread> CreateStandaloneThreadAsync(CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/threads";
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 201:
                return PachcaUtils.Deserialize<Pachca.Sdk.ThreadDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }
}

public class OAuthService
{

    public virtual async System.Threading.Tasks.Task<AccessTokenInfo> GetTokenInfoAsync(CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("OAuth.getTokenInfo is not implemented");
    }

    public virtual async System.Threading.Tasks.Task RevokeTokenAsync(OAuthRevokeRequest request, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("OAuth.revokeToken is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<OAuthToken> ExchangeTokenAsync(OAuthTokenRequest request, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("OAuth.exchangeToken is not implemented");
    }
}

public sealed class OAuthServiceImpl : OAuthService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal OAuthServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<AccessTokenInfo> GetTokenInfoAsync(CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/oauth/token/info";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<AccessTokenInfoDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task RevokeTokenAsync(OAuthRevokeRequest request, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/oauth/revoke";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = PachcaUtils.ToForm(request);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<OAuthToken> ExchangeTokenAsync(OAuthTokenRequest request, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/oauth/token";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = PachcaUtils.ToForm(request);
        using var response = await PachcaUtils.SendWithRetryAsync(PachcaUtils.WithoutToken(_client), httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<OAuthToken>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }
}

public class ProfileService
{

    public virtual async System.Threading.Tasks.Task<User> GetProfileAsync(CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Profile.getProfile is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<UserStatus> GetStatusAsync(CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Profile.getStatus is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<User> UpdateProfileAsync(ProfileUpdateRequest request, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Profile.updateProfile is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<AvatarData> UpdateProfileAvatarAsync(byte[] image, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Profile.updateProfileAvatar is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<UserStatus> UpdateStatusAsync(StatusUpdateRequest request, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Profile.updateStatus is not implemented");
    }

    public virtual async System.Threading.Tasks.Task DeleteProfileAvatarAsync(CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Profile.deleteProfileAvatar is not implemented");
    }

    public virtual async System.Threading.Tasks.Task DeleteStatusAsync(CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Profile.deleteStatus is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<AccessTokenInfo> GetTokenInfoAsync(CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Profile.getTokenInfo is not implemented");
    }
}

public sealed class ProfileServiceImpl : ProfileService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal ProfileServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<User> GetProfileAsync(CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/profile";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<UserDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<UserStatus> GetStatusAsync(CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/profile/status";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<UserStatusDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<User> UpdateProfileAsync(ProfileUpdateRequest request, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/profile";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Put, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<UserDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<AvatarData> UpdateProfileAvatarAsync(byte[] image, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/profile/avatar";
        using var content = new MultipartFormDataContent();
        content.Add(new ByteArrayContent(image), "image", "image");
        using var httpRequest = new HttpRequestMessage(HttpMethod.Put, url);
        httpRequest.Content = content;
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<AvatarDataDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<UserStatus> UpdateStatusAsync(StatusUpdateRequest request, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/profile/status";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Put, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<UserStatusDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task DeleteProfileAvatarAsync(CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/profile/avatar";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task DeleteStatusAsync(CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/profile/status";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<AccessTokenInfo> GetTokenInfoAsync(CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/oauth/token/info";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<AccessTokenInfoDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }
}

public class SearchService
{

    public virtual async System.Threading.Tasks.Task<SearchChatsResponse> SearchChatsAsync(
        string? query = null,
        int? limit = null,
        string? cursor = null,
        SortOrder? order = null,
        DateTimeOffset? createdFrom = null,
        DateTimeOffset? createdTo = null,
        bool? active = null,
        ChatSubtype? chatSubtype = null,
        bool? personal = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Search.searchChats is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<Chat>> SearchChatsAllAsync(
        string? query = null,
        int? limit = null,
        SortOrder? order = null,
        DateTimeOffset? createdFrom = null,
        DateTimeOffset? createdTo = null,
        bool? active = null,
        ChatSubtype? chatSubtype = null,
        bool? personal = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Search.searchChatsAll is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<SearchMessagesResponse> SearchMessagesAsync(
        string? query = null,
        int? limit = null,
        string? cursor = null,
        SortOrder? order = null,
        MessageSearchSort? sort = null,
        DateTimeOffset? createdFrom = null,
        DateTimeOffset? createdTo = null,
        List<int>? chatIds = null,
        List<int>? userIds = null,
        bool? active = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Search.searchMessages is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<Message>> SearchMessagesAllAsync(
        string? query = null,
        int? limit = null,
        SortOrder? order = null,
        MessageSearchSort? sort = null,
        DateTimeOffset? createdFrom = null,
        DateTimeOffset? createdTo = null,
        List<int>? chatIds = null,
        List<int>? userIds = null,
        bool? active = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Search.searchMessagesAll is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<SearchUsersResponse> SearchUsersAsync(
        string? query = null,
        int? limit = null,
        string? cursor = null,
        SearchSortOrder? sort = null,
        SortOrder? order = null,
        DateTimeOffset? createdFrom = null,
        DateTimeOffset? createdTo = null,
        List<UserRole>? companyRoles = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Search.searchUsers is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<User>> SearchUsersAllAsync(
        string? query = null,
        int? limit = null,
        SearchSortOrder? sort = null,
        SortOrder? order = null,
        DateTimeOffset? createdFrom = null,
        DateTimeOffset? createdTo = null,
        List<UserRole>? companyRoles = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Search.searchUsersAll is not implemented");
    }
}

public sealed class SearchServiceImpl : SearchService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal SearchServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<SearchChatsResponse> SearchChatsAsync(
        string? query = null,
        int? limit = null,
        string? cursor = null,
        SortOrder? order = null,
        DateTimeOffset? createdFrom = null,
        DateTimeOffset? createdTo = null,
        bool? active = null,
        ChatSubtype? chatSubtype = null,
        bool? personal = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (query != null)
            queryParts.Add($"query={Uri.EscapeDataString(query)}");
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        if (order != null)
            queryParts.Add($"order={Uri.EscapeDataString(PachcaUtils.EnumToApiString(order.Value))}");
        if (createdFrom != null)
            queryParts.Add($"created_from={Uri.EscapeDataString(createdFrom.Value.ToString("o"))}");
        if (createdTo != null)
            queryParts.Add($"created_to={Uri.EscapeDataString(createdTo.Value.ToString("o"))}");
        if (active != null)
            queryParts.Add($"active={Uri.EscapeDataString((active.Value ? "true" : "false"))}");
        if (chatSubtype != null)
            queryParts.Add($"chat_subtype={Uri.EscapeDataString(PachcaUtils.EnumToApiString(chatSubtype.Value))}");
        if (personal != null)
            queryParts.Add($"personal={Uri.EscapeDataString((personal.Value ? "true" : "false"))}");
        var url = $"{_baseUrl}/search/chats" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<SearchChatsResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<Chat>> SearchChatsAllAsync(
        string? query = null,
        int? limit = null,
        SortOrder? order = null,
        DateTimeOffset? createdFrom = null,
        DateTimeOffset? createdTo = null,
        bool? active = null,
        ChatSubtype? chatSubtype = null,
        bool? personal = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<Chat>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await SearchChatsAsync(query: query, limit: limit, cursor: cursor, order: order, createdFrom: createdFrom, createdTo: createdTo, active: active, chatSubtype: chatSubtype, personal: personal, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext;
        }
        return items;
    }

    public override async System.Threading.Tasks.Task<SearchMessagesResponse> SearchMessagesAsync(
        string? query = null,
        int? limit = null,
        string? cursor = null,
        SortOrder? order = null,
        MessageSearchSort? sort = null,
        DateTimeOffset? createdFrom = null,
        DateTimeOffset? createdTo = null,
        List<int>? chatIds = null,
        List<int>? userIds = null,
        bool? active = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (query != null)
            queryParts.Add($"query={Uri.EscapeDataString(query)}");
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        if (order != null)
            queryParts.Add($"order={Uri.EscapeDataString(PachcaUtils.EnumToApiString(order.Value))}");
        if (sort != null)
            queryParts.Add($"sort={Uri.EscapeDataString(PachcaUtils.EnumToApiString(sort.Value))}");
        if (createdFrom != null)
            queryParts.Add($"created_from={Uri.EscapeDataString(createdFrom.Value.ToString("o"))}");
        if (createdTo != null)
            queryParts.Add($"created_to={Uri.EscapeDataString(createdTo.Value.ToString("o"))}");
        if (chatIds != null)
            foreach (var item in chatIds)
                queryParts.Add($"chat_ids[]={Uri.EscapeDataString(item.ToString()!)}");
        if (userIds != null)
            foreach (var item in userIds)
                queryParts.Add($"user_ids[]={Uri.EscapeDataString(item.ToString()!)}");
        if (active != null)
            queryParts.Add($"active={Uri.EscapeDataString((active.Value ? "true" : "false"))}");
        var url = $"{_baseUrl}/search/messages" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<SearchMessagesResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<Message>> SearchMessagesAllAsync(
        string? query = null,
        int? limit = null,
        SortOrder? order = null,
        MessageSearchSort? sort = null,
        DateTimeOffset? createdFrom = null,
        DateTimeOffset? createdTo = null,
        List<int>? chatIds = null,
        List<int>? userIds = null,
        bool? active = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<Message>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await SearchMessagesAsync(query: query, limit: limit, cursor: cursor, order: order, sort: sort, createdFrom: createdFrom, createdTo: createdTo, chatIds: chatIds, userIds: userIds, active: active, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext;
        }
        return items;
    }

    public override async System.Threading.Tasks.Task<SearchUsersResponse> SearchUsersAsync(
        string? query = null,
        int? limit = null,
        string? cursor = null,
        SearchSortOrder? sort = null,
        SortOrder? order = null,
        DateTimeOffset? createdFrom = null,
        DateTimeOffset? createdTo = null,
        List<UserRole>? companyRoles = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (query != null)
            queryParts.Add($"query={Uri.EscapeDataString(query)}");
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        if (sort != null)
            queryParts.Add($"sort={Uri.EscapeDataString(PachcaUtils.EnumToApiString(sort.Value))}");
        if (order != null)
            queryParts.Add($"order={Uri.EscapeDataString(PachcaUtils.EnumToApiString(order.Value))}");
        if (createdFrom != null)
            queryParts.Add($"created_from={Uri.EscapeDataString(createdFrom.Value.ToString("o"))}");
        if (createdTo != null)
            queryParts.Add($"created_to={Uri.EscapeDataString(createdTo.Value.ToString("o"))}");
        if (companyRoles != null)
            foreach (var item in companyRoles)
                queryParts.Add($"company_roles[]={Uri.EscapeDataString(item.Value)}");
        var url = $"{_baseUrl}/search/users" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<SearchUsersResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<User>> SearchUsersAllAsync(
        string? query = null,
        int? limit = null,
        SearchSortOrder? sort = null,
        SortOrder? order = null,
        DateTimeOffset? createdFrom = null,
        DateTimeOffset? createdTo = null,
        List<UserRole>? companyRoles = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<User>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await SearchUsersAsync(query: query, limit: limit, cursor: cursor, sort: sort, order: order, createdFrom: createdFrom, createdTo: createdTo, companyRoles: companyRoles, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext;
        }
        return items;
    }
}

public class TasksService
{

    public virtual async System.Threading.Tasks.Task<ListTasksResponse> ListTasksAsync(
        TaskStatus? status = null,
        List<int>? chatIds = null,
        List<int>? performerIds = null,
        int? authorId = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Tasks.listTasks is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<Pachca.Sdk.Task>> ListTasksAllAsync(
        TaskStatus? status = null,
        List<int>? chatIds = null,
        List<int>? performerIds = null,
        int? authorId = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Tasks.listTasksAll is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<Pachca.Sdk.Task> GetTaskAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Tasks.getTask is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<Pachca.Sdk.Task> CreateTaskAsync(TaskCreateRequest request, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Tasks.createTask is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<Pachca.Sdk.Task> UpdateTaskAsync(
        int id,
        TaskUpdateRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Tasks.updateTask is not implemented");
    }

    public virtual async System.Threading.Tasks.Task DeleteTaskAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Tasks.deleteTask is not implemented");
    }
}

public sealed class TasksServiceImpl : TasksService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal TasksServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<ListTasksResponse> ListTasksAsync(
        TaskStatus? status = null,
        List<int>? chatIds = null,
        List<int>? performerIds = null,
        int? authorId = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (status != null)
            queryParts.Add($"status={Uri.EscapeDataString(status.Value.Value)}");
        if (chatIds != null)
            foreach (var item in chatIds)
                queryParts.Add($"chat_ids[]={Uri.EscapeDataString(item.ToString()!)}");
        if (performerIds != null)
            foreach (var item in performerIds)
                queryParts.Add($"performer_ids[]={Uri.EscapeDataString(item.ToString()!)}");
        if (authorId != null)
            queryParts.Add($"author_id={Uri.EscapeDataString(authorId.Value.ToString()!)}");
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        var url = $"{_baseUrl}/tasks" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListTasksResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<Pachca.Sdk.Task>> ListTasksAllAsync(
        TaskStatus? status = null,
        List<int>? chatIds = null,
        List<int>? performerIds = null,
        int? authorId = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<Pachca.Sdk.Task>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await ListTasksAsync(status: status, chatIds: chatIds, performerIds: performerIds, authorId: authorId, limit: limit, cursor: cursor, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext ?? true;
        }
        return items;
    }

    public override async System.Threading.Tasks.Task<Pachca.Sdk.Task> GetTaskAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/tasks/{id}";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<Pachca.Sdk.TaskDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<Pachca.Sdk.Task> CreateTaskAsync(TaskCreateRequest request, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/tasks";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 201:
                return PachcaUtils.Deserialize<Pachca.Sdk.TaskDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<Pachca.Sdk.Task> UpdateTaskAsync(
        int id,
        TaskUpdateRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/tasks/{id}";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Put, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<Pachca.Sdk.TaskDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task DeleteTaskAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/tasks/{id}";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }
}

public class UsersService
{

    public virtual async System.Threading.Tasks.Task<ListUsersResponse> ListUsersAsync(
        string? query = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Users.listUsers is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<List<User>> ListUsersAllAsync(
        string? query = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Users.listUsersAll is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<User> GetUserAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Users.getUser is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<UserStatus> GetUserStatusAsync(int userId, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Users.getUserStatus is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<User> CreateUserAsync(UserCreateRequest request, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Users.createUser is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<User> UpdateUserAsync(
        int id,
        UserUpdateRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Users.updateUser is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<AvatarData> UpdateUserAvatarAsync(
        int userId,
        byte[] image,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Users.updateUserAvatar is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<UserStatus> UpdateUserStatusAsync(
        int userId,
        StatusUpdateRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Users.updateUserStatus is not implemented");
    }

    public virtual async System.Threading.Tasks.Task DeleteUserAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Users.deleteUser is not implemented");
    }

    public virtual async System.Threading.Tasks.Task DeleteUserAvatarAsync(int userId, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Users.deleteUserAvatar is not implemented");
    }

    public virtual async System.Threading.Tasks.Task DeleteUserStatusAsync(int userId, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Users.deleteUserStatus is not implemented");
    }
}

public sealed class UsersServiceImpl : UsersService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal UsersServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<ListUsersResponse> ListUsersAsync(
        string? query = null,
        int? limit = null,
        string? cursor = null,
        CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        if (query != null)
            queryParts.Add($"query={Uri.EscapeDataString(query)}");
        if (limit != null)
            queryParts.Add($"limit={Uri.EscapeDataString(limit.Value.ToString()!)}");
        if (cursor != null)
            queryParts.Add($"cursor={Uri.EscapeDataString(cursor)}");
        var url = $"{_baseUrl}/users" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListUsersResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<List<User>> ListUsersAllAsync(
        string? query = null,
        int? limit = null,
        CancellationToken cancellationToken = default)
    {
        var items = new List<User>();
        string? cursor = null;
        var hasNext = true;
        while (hasNext)
        {
            var response = await ListUsersAsync(query: query, limit: limit, cursor: cursor, cancellationToken: cancellationToken).ConfigureAwait(false);
            items.AddRange(response.Data);
            if (response.Data.Count == 0) break;
            cursor = response.Meta.Paginate.NextPage;
            hasNext = response.Meta.Paginate.HasNext ?? true;
        }
        return items;
    }

    public override async System.Threading.Tasks.Task<User> GetUserAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/users/{id}";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<UserDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<UserStatus> GetUserStatusAsync(int userId, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/users/{userId}/status";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<UserStatusDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<User> CreateUserAsync(UserCreateRequest request, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/users";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 201:
                return PachcaUtils.Deserialize<UserDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<User> UpdateUserAsync(
        int id,
        UserUpdateRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/users/{id}";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Put, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<UserDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<AvatarData> UpdateUserAvatarAsync(
        int userId,
        byte[] image,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/users/{userId}/avatar";
        using var content = new MultipartFormDataContent();
        content.Add(new ByteArrayContent(image), "image", "image");
        using var httpRequest = new HttpRequestMessage(HttpMethod.Put, url);
        httpRequest.Content = content;
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<AvatarDataDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<UserStatus> UpdateUserStatusAsync(
        int userId,
        StatusUpdateRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/users/{userId}/status";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Put, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<UserStatusDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task DeleteUserAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/users/{id}";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task DeleteUserAvatarAsync(int userId, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/users/{userId}/avatar";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task DeleteUserStatusAsync(int userId, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/users/{userId}/status";
        using var request = new HttpRequestMessage(HttpMethod.Delete, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }
}

public class ViewsService
{

    public virtual async System.Threading.Tasks.Task<SubmitViewResponseResult> SubmitViewResponseAsync(
        string viewId,
        SubmitViewResponseRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Views.submitViewResponse is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<OpenViewResult> OpenViewAsync(OpenViewRequest request, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Views.openView is not implemented");
    }
}

public sealed class ViewsServiceImpl : ViewsService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal ViewsServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<SubmitViewResponseResult> SubmitViewResponseAsync(
        string viewId,
        SubmitViewResponseRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/views/{viewId}/submit_response";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<SubmitViewResponseResult>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<OpenViewResult> OpenViewAsync(OpenViewRequest request, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/views/open";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 201:
                return PachcaUtils.Deserialize<OpenViewResult>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }
}

[Obsolete("Kept for backward compatibility — use the new service(s).")]
public class CommonService
{

    public virtual async System.Threading.Tasks.Task<UploadParams> GetUploadParamsAsync(CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Common.getUploadParams is not implemented");
    }

    public virtual async System.Threading.Tasks.Task UploadFileAsync(
        string directUrl,
        FileUploadRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Common.uploadFile is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<ListPropertiesResponse> ListPropertiesAsync(SearchEntityType entityType, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Common.listProperties is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<ChatExport> RequestExportAsync(ExportRequest request, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Common.requestExport is not implemented");
    }

    public virtual async System.Threading.Tasks.Task<string> DownloadExportAsync(int id, CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Common.downloadExport is not implemented");
    }
}

public sealed class CommonServiceImpl : CommonService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal CommonServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task<UploadParams> GetUploadParamsAsync(CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/uploads";
        using var request = new HttpRequestMessage(HttpMethod.Post, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 201:
                return PachcaUtils.Deserialize<UploadParams>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task UploadFileAsync(
        string directUrl,
        FileUploadRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = directUrl;
        using var content = new MultipartFormDataContent();
        content.Add(new StringContent($"{request.ContentDisposition}"), "Content-Disposition");
        if (request.Acl != null)
            content.Add(new StringContent($"{request.Acl}"), "acl");
        content.Add(new StringContent($"{request.Policy}"), "policy");
        content.Add(new StringContent($"{request.XAmzCredential}"), "x-amz-credential");
        content.Add(new StringContent($"{request.XAmzAlgorithm}"), "x-amz-algorithm");
        content.Add(new StringContent($"{request.XAmzDate}"), "x-amz-date");
        content.Add(new StringContent($"{request.XAmzSignature}"), "x-amz-signature");
        content.Add(new StringContent($"{request.Key}"), "key");
        if (request.Bucket != null)
            content.Add(new StringContent($"{request.Bucket}"), "bucket");
        content.Add(new ByteArrayContent(request.File), "file", "file");
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = content;
        using var response = await PachcaUtils.SendWithRetryAsync(PachcaUtils.WithoutToken(_client), httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<ListPropertiesResponse> ListPropertiesAsync(SearchEntityType entityType, CancellationToken cancellationToken = default)
    {
        var queryParts = new List<string>();
        queryParts.Add($"entity_type={Uri.EscapeDataString(PachcaUtils.EnumToApiString(entityType))}");
        var url = $"{_baseUrl}/custom_properties" + (queryParts.Count > 0 ? "?" + string.Join("&", queryParts) : "");
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 200:
                return PachcaUtils.Deserialize<ListPropertiesResponse>(json);
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<ChatExport> RequestExportAsync(ExportRequest request, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/chats/exports";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Headers.TryAddWithoutValidation("Prefer", "return=representation");
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 202:
                return PachcaUtils.Deserialize<ChatExportDataWrapper>(json).Data;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }

    public override async System.Threading.Tasks.Task<string> DownloadExportAsync(int id, CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/chats/exports/{id}";
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        using var response = await PachcaUtils.SendWithRetryAsync(_client, request, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 302:
                return response.Headers.Location?.ToString()
                    ?? throw new InvalidOperationException("Missing Location header in redirect response");
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }
}

[Obsolete("Kept for backward compatibility — use the new service(s).")]
public class LinkPreviewsService
{

    public virtual async System.Threading.Tasks.Task CreateLinkPreviewsAsync(
        int id,
        LinkPreviewsRequest request,
        CancellationToken cancellationToken = default)
    {
        throw new NotImplementedException("Link Previews.createLinkPreviews is not implemented");
    }
}

public sealed class LinkPreviewsServiceImpl : LinkPreviewsService
{
    private readonly string _baseUrl;
    private readonly HttpClient _client;

    internal LinkPreviewsServiceImpl(string baseUrl, HttpClient client)
    {
        _baseUrl = baseUrl;
        _client = client;
    }

    public override async System.Threading.Tasks.Task CreateLinkPreviewsAsync(
        int id,
        LinkPreviewsRequest request,
        CancellationToken cancellationToken = default)
    {
        var url = $"{_baseUrl}/messages/{id}/link_previews";
        using var httpRequest = new HttpRequestMessage(HttpMethod.Post, url);
        httpRequest.Content = new StringContent(PachcaUtils.Serialize(request), Encoding.UTF8, "application/json");
        using var response = await PachcaUtils.SendWithRetryAsync(_client, httpRequest, cancellationToken).ConfigureAwait(false);
        var json = await response.Content.ReadAsStringAsync(cancellationToken).ConfigureAwait(false);
        switch ((int)response.StatusCode)
        {
            case 204:
                return;
            default:
                throw PachcaUtils.ErrorFromResponse((int)response.StatusCode, json);
        }
    }
}

/// <summary>The authorization link and the PKCE pair of the OAuth flow.</summary>
public static class PachcaOAuth
{
    public const string AuthorizeUrl = "https://app.pachca.com/apps/authorize";

    /// <summary>Keep CodeVerifier until the code exchange, put CodeChallenge into the link.</summary>
    public sealed record Pkce(string CodeVerifier, string CodeChallenge);

    /// <summary>A random code verifier and its SHA-256 challenge.</summary>
    public static Pkce CreatePkce()
    {
        var verifier = Base64Url(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32));
        var digest = System.Security.Cryptography.SHA256.HashData(Encoding.ASCII.GetBytes(verifier));
        return new Pkce(verifier, Base64Url(digest));
    }

    /// <summary>The authorization link for a message button: the consent screen with PKCE (S256).</summary>
    public static string BuildAuthorizeUrl(
        string clientId,
        string redirectUri,
        string state,
        string codeChallenge,
        string authorizeUrl = AuthorizeUrl)
    {
        return authorizeUrl
            + "?client_id=" + Uri.EscapeDataString(clientId)
            + "&redirect_uri=" + Uri.EscapeDataString(redirectUri)
            + "&response_type=code"
            + "&state=" + Uri.EscapeDataString(state)
            + "&code_challenge=" + Uri.EscapeDataString(codeChallenge)
            + "&code_challenge_method=S256";
    }

    private static string Base64Url(byte[] data) =>
        Convert.ToBase64String(data).TrimEnd('=').Replace('+', '-').Replace('/', '_');
}

public static class PachcaConstants
{
    public const string PachcaApiUrl = "https://api.pachca.com/api/shared/v1";
}

public sealed class PachcaClient : IDisposable
{
    private readonly HttpClient? _client;

    public AppFunctionsService AppFunctions { get; }
    public AppsService Apps { get; }
    public BotsService Bots { get; }
    public ChatsService Chats { get; }
    public CommonService Common { get; }
    public CompanyService Company { get; }
    public CustomPropertiesService CustomProperties { get; }
    public DraftsService Drafts { get; }
    public FilesService Files { get; }
    public GroupTagsService GroupTags { get; }
    public ImportantMessagesService ImportantMessages { get; }
    public LinkPreviewsService LinkPreviews { get; }
    public MembersService Members { get; }
    public MessagesService Messages { get; }
    public OAuthService Oauth { get; }
    public ProfileService Profile { get; }
    public ReactionsService Reactions { get; }
    public ReadMembersService ReadMembers { get; }
    public SearchService Search { get; }
    public SecurityService Security { get; }
    public TasksService Tasks { get; }
    public ThreadsService Threads { get; }
    public UsersService Users { get; }
    public ViewsService Views { get; }

    private PachcaClient(AppFunctionsService appFunctions, AppsService apps, BotsService bots, ChatsService chats, CommonService common, CompanyService company, CustomPropertiesService customProperties, DraftsService drafts, FilesService files, GroupTagsService groupTags, ImportantMessagesService importantMessages, LinkPreviewsService linkPreviews, MembersService members, MessagesService messages, OAuthService oauth, ProfileService profile, ReactionsService reactions, ReadMembersService readMembers, SearchService search, SecurityService security, TasksService tasks, ThreadsService threads, UsersService users, ViewsService views)
    {
        AppFunctions = appFunctions;
        Apps = apps;
        Bots = bots;
        Chats = chats;
        Common = common;
        Company = company;
        CustomProperties = customProperties;
        Drafts = drafts;
        Files = files;
        GroupTags = groupTags;
        ImportantMessages = importantMessages;
        LinkPreviews = linkPreviews;
        Members = members;
        Messages = messages;
        Oauth = oauth;
        Profile = profile;
        Reactions = reactions;
        ReadMembers = readMembers;
        Search = search;
        Security = security;
        Tasks = tasks;
        Threads = threads;
        Users = users;
        Views = views;
    }

    public PachcaClient(string token, string baseUrl = PachcaConstants.PachcaApiUrl, AppFunctionsService? appFunctions = null, AppsService? apps = null, BotsService? bots = null, ChatsService? chats = null, CommonService? common = null, CompanyService? company = null, CustomPropertiesService? customProperties = null, DraftsService? drafts = null, FilesService? files = null, GroupTagsService? groupTags = null, ImportantMessagesService? importantMessages = null, LinkPreviewsService? linkPreviews = null, MembersService? members = null, MessagesService? messages = null, OAuthService? oauth = null, ProfileService? profile = null, ReactionsService? reactions = null, ReadMembersService? readMembers = null, SearchService? search = null, SecurityService? security = null, TasksService? tasks = null, ThreadsService? threads = null, UsersService? users = null, ViewsService? views = null)
    {
        var handler = new SocketsHttpHandler
        {
            AllowAutoRedirect = false,
        };
        _client = new HttpClient(handler);
        _client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", token);

        AppFunctions = appFunctions ?? new AppFunctionsServiceImpl(baseUrl, _client);
        Apps = apps ?? new AppsServiceImpl(baseUrl, _client);
        Bots = bots ?? new BotsServiceImpl(baseUrl, _client);
        Chats = chats ?? new ChatsServiceImpl(baseUrl, _client);
        Common = common ?? new CommonServiceImpl(baseUrl, _client);
        Company = company ?? new CompanyServiceImpl(baseUrl, _client);
        CustomProperties = customProperties ?? new CustomPropertiesServiceImpl(baseUrl, _client);
        Drafts = drafts ?? new DraftsServiceImpl(baseUrl, _client);
        Files = files ?? new FilesServiceImpl(baseUrl, _client);
        GroupTags = groupTags ?? new GroupTagsServiceImpl(baseUrl, _client);
        ImportantMessages = importantMessages ?? new ImportantMessagesServiceImpl(baseUrl, _client);
        LinkPreviews = linkPreviews ?? new LinkPreviewsServiceImpl(baseUrl, _client);
        Members = members ?? new MembersServiceImpl(baseUrl, _client);
        Messages = messages ?? new MessagesServiceImpl(baseUrl, _client);
        Oauth = oauth ?? new OAuthServiceImpl(baseUrl, _client);
        Profile = profile ?? new ProfileServiceImpl(baseUrl, _client);
        Reactions = reactions ?? new ReactionsServiceImpl(baseUrl, _client);
        ReadMembers = readMembers ?? new ReadMembersServiceImpl(baseUrl, _client);
        Search = search ?? new SearchServiceImpl(baseUrl, _client);
        Security = security ?? new SecurityServiceImpl(baseUrl, _client);
        Tasks = tasks ?? new TasksServiceImpl(baseUrl, _client);
        Threads = threads ?? new ThreadsServiceImpl(baseUrl, _client);
        Users = users ?? new UsersServiceImpl(baseUrl, _client);
        Views = views ?? new ViewsServiceImpl(baseUrl, _client);
    }

    public PachcaClient(string baseUrl, HttpClient client, AppFunctionsService? appFunctions = null, AppsService? apps = null, BotsService? bots = null, ChatsService? chats = null, CommonService? common = null, CompanyService? company = null, CustomPropertiesService? customProperties = null, DraftsService? drafts = null, FilesService? files = null, GroupTagsService? groupTags = null, ImportantMessagesService? importantMessages = null, LinkPreviewsService? linkPreviews = null, MembersService? members = null, MessagesService? messages = null, OAuthService? oauth = null, ProfileService? profile = null, ReactionsService? reactions = null, ReadMembersService? readMembers = null, SearchService? search = null, SecurityService? security = null, TasksService? tasks = null, ThreadsService? threads = null, UsersService? users = null, ViewsService? views = null)
    {
        _client = client;

        AppFunctions = appFunctions ?? new AppFunctionsServiceImpl(baseUrl, _client);
        Apps = apps ?? new AppsServiceImpl(baseUrl, _client);
        Bots = bots ?? new BotsServiceImpl(baseUrl, _client);
        Chats = chats ?? new ChatsServiceImpl(baseUrl, _client);
        Common = common ?? new CommonServiceImpl(baseUrl, _client);
        Company = company ?? new CompanyServiceImpl(baseUrl, _client);
        CustomProperties = customProperties ?? new CustomPropertiesServiceImpl(baseUrl, _client);
        Drafts = drafts ?? new DraftsServiceImpl(baseUrl, _client);
        Files = files ?? new FilesServiceImpl(baseUrl, _client);
        GroupTags = groupTags ?? new GroupTagsServiceImpl(baseUrl, _client);
        ImportantMessages = importantMessages ?? new ImportantMessagesServiceImpl(baseUrl, _client);
        LinkPreviews = linkPreviews ?? new LinkPreviewsServiceImpl(baseUrl, _client);
        Members = members ?? new MembersServiceImpl(baseUrl, _client);
        Messages = messages ?? new MessagesServiceImpl(baseUrl, _client);
        Oauth = oauth ?? new OAuthServiceImpl(baseUrl, _client);
        Profile = profile ?? new ProfileServiceImpl(baseUrl, _client);
        Reactions = reactions ?? new ReactionsServiceImpl(baseUrl, _client);
        ReadMembers = readMembers ?? new ReadMembersServiceImpl(baseUrl, _client);
        Search = search ?? new SearchServiceImpl(baseUrl, _client);
        Security = security ?? new SecurityServiceImpl(baseUrl, _client);
        Tasks = tasks ?? new TasksServiceImpl(baseUrl, _client);
        Threads = threads ?? new ThreadsServiceImpl(baseUrl, _client);
        Users = users ?? new UsersServiceImpl(baseUrl, _client);
        Views = views ?? new ViewsServiceImpl(baseUrl, _client);
    }

    public static PachcaClient Stub(AppFunctionsService? appFunctions = null, AppsService? apps = null, BotsService? bots = null, ChatsService? chats = null, CommonService? common = null, CompanyService? company = null, CustomPropertiesService? customProperties = null, DraftsService? drafts = null, FilesService? files = null, GroupTagsService? groupTags = null, ImportantMessagesService? importantMessages = null, LinkPreviewsService? linkPreviews = null, MembersService? members = null, MessagesService? messages = null, OAuthService? oauth = null, ProfileService? profile = null, ReactionsService? reactions = null, ReadMembersService? readMembers = null, SearchService? search = null, SecurityService? security = null, TasksService? tasks = null, ThreadsService? threads = null, UsersService? users = null, ViewsService? views = null)
    {
        return new PachcaClient(appFunctions ?? new AppFunctionsService(), apps ?? new AppsService(), bots ?? new BotsService(), chats ?? new ChatsService(), common ?? new CommonService(), company ?? new CompanyService(), customProperties ?? new CustomPropertiesService(), drafts ?? new DraftsService(), files ?? new FilesService(), groupTags ?? new GroupTagsService(), importantMessages ?? new ImportantMessagesService(), linkPreviews ?? new LinkPreviewsService(), members ?? new MembersService(), messages ?? new MessagesService(), oauth ?? new OAuthService(), profile ?? new ProfileService(), reactions ?? new ReactionsService(), readMembers ?? new ReadMembersService(), search ?? new SearchService(), security ?? new SecurityService(), tasks ?? new TasksService(), threads ?? new ThreadsService(), users ?? new UsersService(), views ?? new ViewsService());
    }

    public void Dispose()
    {
        _client?.Dispose();
        GC.SuppressFinalize(this);
    }
}

from __future__ import annotations

import asyncio
from collections import deque
from datetime import datetime, timezone
from typing import AsyncIterator, TypeVar

import base64
import hashlib
import secrets
from dataclasses import dataclass
from urllib.parse import urlencode

import httpx

from .models import (
    ListAppFunctionsResponse,
    OAuthError,
    OAuthErrorCode,
    ApiError,
    ReadAppFunctionParams,
    SearchAppFunctionsParams,
    SearchAppFunctionsResponse,
    AppFunctionCallRequest,
    ListAppsResponse,
    PachcaApp,
    AppAccess,
    ListAppAudiencesResponse,
    ListAppBotsResponse,
    ListAppConnectorsResponse,
    ListAppFunctionContractsResponse,
    GetAppDependenciesResponse,
    AppLimits,
    ListAppLogsParams,
    ListAppLogsResponse,
    ListAppSchedulesResponse,
    ListAppSecretsResponse,
    AppSource,
    SearchAppsParams,
    SearchAppsResponse,
    AppCreateRequest,
    AppVersionRequest,
    AppRelease,
    AppUpdateRequest,
    UpdateAppAudienceResponse,
    AppBotRequest,
    AppConnectorRequest,
    GetAuditEventsParams,
    GetAuditEventsResponse,
    AuditEvent,
    AuditEventKey,
    ListBotsParams,
    ListBotsResponse,
    BotResponse,
    BotScopeCatalog,
    ListBotTokensParams,
    ListBotTokensResponse,
    BotAccessToken,
    ListCompanyBotsParams,
    ListCompanyBotsResponse,
    CompanyBotResponse,
    GetWebhookEventsParams,
    GetWebhookEventsResponse,
    WebhookEvent,
    WebhookPayloadUnion,
    WebhookEventsStream,
    BotSelfTokenResponse,
    BotCreateRequest,
    BotCreateResponse,
    BotTokenCreateRequest,
    BotWebhookSelfUpdateRequest,
    BotSelfResponse,
    BotUpdateRequest,
    AvatarData,
    BotTokenUpdateRequest,
    ListChatsParams,
    ListChatsResponse,
    Chat,
    ChatSortField,
    SortOrder,
    ChatAvailability,
    ListCompanyChatsParams,
    ListCompanyChatsResponse,
    ChatActivity,
    ChatCreateRequest,
    CreateChatResponse,
    ExportRequest,
    ChatExport,
    VideoRoomLinkCreateRequest,
    VideoRoomLink,
    ChatUpdateRequest,
    ChatReadPosition,
    MarkChatUnreadRequest,
    ListMembersParams,
    ListMembersResponse,
    User,
    ChatMemberRoleFilter,
    AddMembersRequest,
    ChatMemberRole,
    ListPinnedMessagesParams,
    ListPinnedMessagesResponse,
    Message,
    GetMessageHistoryResponse,
    ListChatMessagesParams,
    ListChatMessagesResponse,
    MessageSortField,
    MessageCreateRequest,
    LinkPreviewsRequest,
    MessageUpdateRequest,
    Company,
    InviteLink,
    CompanyUpdateRequest,
    ListPropertiesParams,
    ListPropertiesResponse,
    SearchEntityType,
    DownloadFileParams,
    FileTarget,
    FileUploadRequest,
    UploadParams,
    ListDraftsParams,
    ListDraftsResponse,
    Draft,
    DraftType,
    MessageEntityType,
    DraftCreateRequest,
    DraftUpdateRequest,
    ListTagsParams,
    ListTagsResponse,
    GroupTag,
    GetTagUsersParams,
    GetTagUsersResponse,
    GroupTagRequest,
    ListImportantMessagesParams,
    ListImportantMessagesResponse,
    ListReactionsParams,
    ListReactionsResponse,
    Reaction,
    ReactionRequest,
    RemoveReactionParams,
    ListReadMembersParams,
    ListReadMembersResponse,
    ListThreadsParams,
    ListThreadsResponse,
    Thread,
    AccessTokenInfo,
    OAuthRevokeRequest,
    OAuthTokenRequest,
    OAuthToken,
    UserStatus,
    ProfileUpdateRequest,
    StatusUpdateRequest,
    SearchChatsParams,
    SearchChatsResponse,
    ChatSubtype,
    SearchMessagesParams,
    SearchMessagesResponse,
    MessageSearchSort,
    SearchUsersParams,
    SearchUsersResponse,
    SearchSortOrder,
    ListTasksParams,
    ListTasksResponse,
    Task,
    TaskStatus,
    TaskCreateRequest,
    TaskUpdateRequest,
    ListUsersParams,
    ListUsersResponse,
    UserCreateRequest,
    UserUpdateRequest,
    SubmitViewResponseRequest,
    SubmitViewResponseResult,
    OpenViewRequest,
    OpenViewResult,
)
from .utils import deserialize, serialize, RetryTransport

TPayload = TypeVar("TPayload", bound=WebhookPayloadUnion)


def _form_data(fields: dict) -> dict[str, str]:
    # A form body (application/x-www-form-urlencoded): booleans go as true and false like in JSON.
    return {k: str(v).lower() if isinstance(v, bool) else str(v) for k, v in fields.items() if v is not None}


def _error_body(response: httpx.Response) -> object:
    # The body of an error answer, or None when it is empty or not JSON (a 404 without a body, a proxy page).
    try:
        return response.json()
    except ValueError:
        return None


def _error_from_response(response: httpx.Response) -> Exception:
    # An error body is either {"errors": [...]} or the OAuth form {"error", "error_description"},
    # which also comes with 400 and 403 (insufficient_scope, invalid_grant). The body decides the class.
    # An empty body or one that is not JSON gives an ApiError with no errors. The status code stays in status_code.
    body = _error_body(response)
    if isinstance(body, dict) and isinstance(body.get("error"), str) and "errors" not in body:
        return OAuthError(error=OAuthErrorCode(body["error"]), error_description=str(body.get("error_description") or ""))
    error = ApiError(errors=[])
    errors = body.get("errors") if isinstance(body, dict) else None
    if isinstance(errors, list) and all(isinstance(item, dict) for item in errors):
        try:
            error = deserialize(ApiError, body)
        except (TypeError, ValueError):
            pass  # errors of another shape: the status code still says what happened
    error.status_code = response.status_code
    return error


PACHCA_AUTHORIZE_URL = "https://app.pachca.com/apps/authorize"


@dataclass
class Pkce:
    # A PKCE pair: keep code_verifier until the code exchange, put code_challenge into the link.
    code_verifier: str
    code_challenge: str


def _base64_url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def create_pkce() -> Pkce:
    # A random code_verifier and its SHA-256 code_challenge.
    code_verifier = _base64_url(secrets.token_bytes(32))
    return Pkce(code_verifier, _base64_url(hashlib.sha256(code_verifier.encode()).digest()))


def build_authorize_url(
    client_id: str,
    redirect_uri: str,
    state: str,
    code_challenge: str,
    authorize_url: str = PACHCA_AUTHORIZE_URL,
) -> str:
    # The authorization link for a message button: the consent screen with PKCE (S256).
    query = urlencode({
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "state": state,
        "code_challenge": code_challenge,
        "code_challenge_method": "S256",
    })
    return f"{authorize_url}?{query}"

class AppFunctionsService:
    async def list_app_functions(
        self,
        app_id: str,
    ) -> ListAppFunctionsResponse:
        raise NotImplementedError("App functions.listAppFunctions is not implemented")

    async def read_app_function(
        self,
        app_id: str,
        fn: str,
        params: ReadAppFunctionParams | None = None,
    ) -> object:
        raise NotImplementedError("App functions.readAppFunction is not implemented")

    async def search_app_functions(
        self,
        app_id: str,
        params: SearchAppFunctionsParams,
    ) -> SearchAppFunctionsResponse:
        raise NotImplementedError("App functions.searchAppFunctions is not implemented")

    async def call_app_function(
        self,
        app_id: str,
        fn: str,
        request: AppFunctionCallRequest,
    ) -> object:
        raise NotImplementedError("App functions.callAppFunction is not implemented")


class AppFunctionsServiceImpl(AppFunctionsService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def list_app_functions(
        self,
        app_id: str,
    ) -> ListAppFunctionsResponse:
        response = await self._client.get(
            f"/app_functions/{app_id}",
        )
        match response.status_code:
            case 200:
                return deserialize(ListAppFunctionsResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def read_app_function(
        self,
        app_id: str,
        fn: str,
        params: ReadAppFunctionParams | None = None,
    ) -> object:
        query: dict[str, str] = {}
        if params is not None and params.args is not None:
            query["args"] = params.args
        response = await self._client.get(
            f"/app_functions/{app_id}/{fn}",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(object, response.json())
            case _:
                raise _error_from_response(response)

    async def search_app_functions(
        self,
        app_id: str,
        params: SearchAppFunctionsParams,
    ) -> SearchAppFunctionsResponse:
        query: list[tuple[str, str]] = []
        query.append(("query", params.query))
        response = await self._client.get(
            f"/app_functions/{app_id}/search",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(SearchAppFunctionsResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def call_app_function(
        self,
        app_id: str,
        fn: str,
        request: AppFunctionCallRequest,
    ) -> object:
        response = await self._client.post(
            f"/app_functions/{app_id}/{fn}",
            json=serialize(request),
        )
        match response.status_code:
            case 200:
                return deserialize(object, response.json())
            case _:
                raise _error_from_response(response)


class AppsService:
    async def list_apps(
        self) -> ListAppsResponse:
        raise NotImplementedError("Apps.listApps is not implemented")

    async def get_app(
        self,
        id: str,
    ) -> PachcaApp:
        raise NotImplementedError("Apps.getApp is not implemented")

    async def get_app_access(
        self,
        id: str,
    ) -> AppAccess:
        raise NotImplementedError("Apps.getAppAccess is not implemented")

    async def list_app_audiences(
        self,
        id: str,
    ) -> ListAppAudiencesResponse:
        raise NotImplementedError("Apps.listAppAudiences is not implemented")

    async def list_app_bots(
        self,
        id: str,
    ) -> ListAppBotsResponse:
        raise NotImplementedError("Apps.listAppBots is not implemented")

    async def list_app_connectors(
        self,
        id: str,
    ) -> ListAppConnectorsResponse:
        raise NotImplementedError("Apps.listAppConnectors is not implemented")

    async def list_app_function_contracts(
        self,
        id: str,
    ) -> ListAppFunctionContractsResponse:
        raise NotImplementedError("Apps.listAppFunctionContracts is not implemented")

    async def get_app_dependencies(
        self,
        id: str,
    ) -> GetAppDependenciesResponse:
        raise NotImplementedError("Apps.getAppDependencies is not implemented")

    async def get_app_limits(
        self,
        id: str,
    ) -> AppLimits:
        raise NotImplementedError("Apps.getAppLimits is not implemented")

    async def list_app_logs(
        self,
        id: str,
        params: ListAppLogsParams | None = None,
    ) -> ListAppLogsResponse:
        raise NotImplementedError("Apps.listAppLogs is not implemented")

    async def list_app_schedules(
        self,
        id: str,
    ) -> ListAppSchedulesResponse:
        raise NotImplementedError("Apps.listAppSchedules is not implemented")

    async def list_app_secrets(
        self,
        id: str,
    ) -> ListAppSecretsResponse:
        raise NotImplementedError("Apps.listAppSecrets is not implemented")

    async def get_app_source(
        self,
        id: str,
    ) -> AppSource:
        raise NotImplementedError("Apps.getAppSource is not implemented")

    async def search_apps(
        self,
        params: SearchAppsParams,
    ) -> SearchAppsResponse:
        raise NotImplementedError("Apps.searchApps is not implemented")

    async def create_app(
        self,
        request: AppCreateRequest,
    ) -> PachcaApp:
        raise NotImplementedError("Apps.createApp is not implemented")

    async def cancel_app_schedule(
        self,
        id: str,
        schedule_id: str,
    ) -> None:
        raise NotImplementedError("Apps.cancelAppSchedule is not implemented")

    async def pause_app_schedule(
        self,
        id: str,
        schedule_id: str,
    ) -> None:
        raise NotImplementedError("Apps.pauseAppSchedule is not implemented")

    async def resume_app_schedule(
        self,
        id: str,
        schedule_id: str,
    ) -> None:
        raise NotImplementedError("Apps.resumeAppSchedule is not implemented")

    async def stop_app_schedule(
        self,
        id: str,
        schedule_id: str,
    ) -> None:
        raise NotImplementedError("Apps.stopAppSchedule is not implemented")

    async def create_app_version(
        self,
        id: str,
        request: AppVersionRequest,
    ) -> AppRelease:
        raise NotImplementedError("Apps.createAppVersion is not implemented")

    async def update_app(
        self,
        id: str,
        request: AppUpdateRequest,
    ) -> PachcaApp:
        raise NotImplementedError("Apps.updateApp is not implemented")

    async def update_app_access(
        self,
        id: str,
        rules: list[AppAudienceRule],
    ) -> AppAccess:
        raise NotImplementedError("Apps.updateAppAccess is not implemented")

    async def update_app_audience(
        self,
        id: str,
        name: str,
        rules: list[AppAudienceRule],
    ) -> UpdateAppAudienceResponse:
        raise NotImplementedError("Apps.updateAppAudience is not implemented")

    async def set_app_bot(
        self,
        id: str,
        name: str,
        request: AppBotRequest,
    ) -> None:
        raise NotImplementedError("Apps.setAppBot is not implemented")

    async def set_app_connector(
        self,
        id: str,
        name: str,
        request: AppConnectorRequest,
    ) -> None:
        raise NotImplementedError("Apps.setAppConnector is not implemented")

    async def set_app_secret(
        self,
        id: str,
        name: str,
        value: str,
    ) -> None:
        raise NotImplementedError("Apps.setAppSecret is not implemented")

    async def delete_app(
        self,
        id: str,
    ) -> None:
        raise NotImplementedError("Apps.deleteApp is not implemented")

    async def delete_app_bot(
        self,
        id: str,
        name: str,
    ) -> None:
        raise NotImplementedError("Apps.deleteAppBot is not implemented")

    async def delete_app_connector(
        self,
        id: str,
        name: str,
    ) -> None:
        raise NotImplementedError("Apps.deleteAppConnector is not implemented")

    async def delete_app_secret(
        self,
        id: str,
        name: str,
    ) -> None:
        raise NotImplementedError("Apps.deleteAppSecret is not implemented")


class AppsServiceImpl(AppsService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def list_apps(
        self) -> ListAppsResponse:
        response = await self._client.get(
            "/apps",
        )
        match response.status_code:
            case 200:
                return deserialize(ListAppsResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def get_app(
        self,
        id: str,
    ) -> PachcaApp:
        response = await self._client.get(
            f"/apps/{id}",
        )
        match response.status_code:
            case 200:
                return deserialize(PachcaApp, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def get_app_access(
        self,
        id: str,
    ) -> AppAccess:
        response = await self._client.get(
            f"/apps/{id}/access",
        )
        match response.status_code:
            case 200:
                return deserialize(AppAccess, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def list_app_audiences(
        self,
        id: str,
    ) -> ListAppAudiencesResponse:
        response = await self._client.get(
            f"/apps/{id}/audiences",
        )
        match response.status_code:
            case 200:
                return deserialize(ListAppAudiencesResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_app_bots(
        self,
        id: str,
    ) -> ListAppBotsResponse:
        response = await self._client.get(
            f"/apps/{id}/bots",
        )
        match response.status_code:
            case 200:
                return deserialize(ListAppBotsResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_app_connectors(
        self,
        id: str,
    ) -> ListAppConnectorsResponse:
        response = await self._client.get(
            f"/apps/{id}/connectors",
        )
        match response.status_code:
            case 200:
                return deserialize(ListAppConnectorsResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_app_function_contracts(
        self,
        id: str,
    ) -> ListAppFunctionContractsResponse:
        response = await self._client.get(
            f"/apps/{id}/contract",
        )
        match response.status_code:
            case 200:
                return deserialize(ListAppFunctionContractsResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def get_app_dependencies(
        self,
        id: str,
    ) -> GetAppDependenciesResponse:
        response = await self._client.get(
            f"/apps/{id}/dependencies",
        )
        match response.status_code:
            case 200:
                return deserialize(GetAppDependenciesResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def get_app_limits(
        self,
        id: str,
    ) -> AppLimits:
        response = await self._client.get(
            f"/apps/{id}/limits",
        )
        match response.status_code:
            case 200:
                return deserialize(AppLimits, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def list_app_logs(
        self,
        id: str,
        params: ListAppLogsParams | None = None,
    ) -> ListAppLogsResponse:
        query: dict[str, str] = {}
        if params is not None and params.n is not None:
            query["n"] = str(params.n)
        response = await self._client.get(
            f"/apps/{id}/logs",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(ListAppLogsResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_app_schedules(
        self,
        id: str,
    ) -> ListAppSchedulesResponse:
        response = await self._client.get(
            f"/apps/{id}/schedules",
        )
        match response.status_code:
            case 200:
                return deserialize(ListAppSchedulesResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_app_secrets(
        self,
        id: str,
    ) -> ListAppSecretsResponse:
        response = await self._client.get(
            f"/apps/{id}/secrets",
        )
        match response.status_code:
            case 200:
                return deserialize(ListAppSecretsResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def get_app_source(
        self,
        id: str,
    ) -> AppSource:
        response = await self._client.get(
            f"/apps/{id}/source",
        )
        match response.status_code:
            case 200:
                return deserialize(AppSource, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def search_apps(
        self,
        params: SearchAppsParams,
    ) -> SearchAppsResponse:
        query: list[tuple[str, str]] = []
        query.append(("query", params.query))
        response = await self._client.get(
            "/apps/search",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(SearchAppsResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def create_app(
        self,
        request: AppCreateRequest,
    ) -> PachcaApp:
        response = await self._client.post(
            "/apps",
            json=serialize(request),
        )
        match response.status_code:
            case 201:
                return deserialize(PachcaApp, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def cancel_app_schedule(
        self,
        id: str,
        schedule_id: str,
    ) -> None:
        response = await self._client.post(
            f"/apps/{id}/schedules/{schedule_id}/cancel",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def pause_app_schedule(
        self,
        id: str,
        schedule_id: str,
    ) -> None:
        response = await self._client.post(
            f"/apps/{id}/schedules/{schedule_id}/pause",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def resume_app_schedule(
        self,
        id: str,
        schedule_id: str,
    ) -> None:
        response = await self._client.post(
            f"/apps/{id}/schedules/{schedule_id}/resume",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def stop_app_schedule(
        self,
        id: str,
        schedule_id: str,
    ) -> None:
        response = await self._client.post(
            f"/apps/{id}/schedules/{schedule_id}/stop",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def create_app_version(
        self,
        id: str,
        request: AppVersionRequest,
    ) -> AppRelease:
        response = await self._client.post(
            f"/apps/{id}/versions",
            json=serialize(request),
        )
        match response.status_code:
            case 200:
                return deserialize(AppRelease, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def update_app(
        self,
        id: str,
        request: AppUpdateRequest,
    ) -> PachcaApp:
        response = await self._client.put(
            f"/apps/{id}",
            json=serialize(request),
        )
        match response.status_code:
            case 200:
                return deserialize(PachcaApp, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def update_app_access(
        self,
        id: str,
        rules: list[AppAudienceRule],
    ) -> AppAccess:
        response = await self._client.put(
            f"/apps/{id}/access",
            json={"rules": rules},
        )
        match response.status_code:
            case 200:
                return deserialize(AppAccess, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def update_app_audience(
        self,
        id: str,
        name: str,
        rules: list[AppAudienceRule],
    ) -> UpdateAppAudienceResponse:
        response = await self._client.put(
            f"/apps/{id}/audiences/{name}",
            json={"rules": rules},
        )
        match response.status_code:
            case 200:
                return deserialize(UpdateAppAudienceResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def set_app_bot(
        self,
        id: str,
        name: str,
        request: AppBotRequest,
    ) -> None:
        response = await self._client.put(
            f"/apps/{id}/bots/{name}",
            json=serialize(request),
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def set_app_connector(
        self,
        id: str,
        name: str,
        request: AppConnectorRequest,
    ) -> None:
        response = await self._client.put(
            f"/apps/{id}/connectors/{name}",
            json=serialize(request),
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def set_app_secret(
        self,
        id: str,
        name: str,
        value: str,
    ) -> None:
        response = await self._client.put(
            f"/apps/{id}/secrets/{name}",
            json={"value": value},
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def delete_app(
        self,
        id: str,
    ) -> None:
        response = await self._client.delete(
            f"/apps/{id}",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def delete_app_bot(
        self,
        id: str,
        name: str,
    ) -> None:
        response = await self._client.delete(
            f"/apps/{id}/bots/{name}",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def delete_app_connector(
        self,
        id: str,
        name: str,
    ) -> None:
        response = await self._client.delete(
            f"/apps/{id}/connectors/{name}",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def delete_app_secret(
        self,
        id: str,
        name: str,
    ) -> None:
        response = await self._client.delete(
            f"/apps/{id}/secrets/{name}",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)


class SecurityService:
    async def get_audit_events(
        self,
        params: GetAuditEventsParams | None = None,
    ) -> GetAuditEventsResponse:
        raise NotImplementedError("Security.getAuditEvents is not implemented")

    async def get_audit_events_all(
        self,
        params: GetAuditEventsParams | None = None,
    ) -> list[AuditEvent]:
        raise NotImplementedError("Security.getAuditEventsAll is not implemented")


class SecurityServiceImpl(SecurityService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def get_audit_events(
        self,
        params: GetAuditEventsParams | None = None,
    ) -> GetAuditEventsResponse:
        query: dict[str, str] = {}
        if params is not None and params.start_time is not None:
            query["start_time"] = params.start_time.isoformat()
        if params is not None and params.end_time is not None:
            query["end_time"] = params.end_time.isoformat()
        if params is not None and params.event_key is not None:
            query["event_key"] = params.event_key
        if params is not None and params.actor_id is not None:
            query["actor_id"] = params.actor_id
        if params is not None and params.actor_type is not None:
            query["actor_type"] = params.actor_type
        if params is not None and params.entity_id is not None:
            query["entity_id"] = params.entity_id
        if params is not None and params.entity_type is not None:
            query["entity_type"] = params.entity_type
        if params is not None and params.limit is not None:
            query["limit"] = str(params.limit)
        if params is not None and params.cursor is not None:
            query["cursor"] = params.cursor
        response = await self._client.get(
            "/audit_events",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(GetAuditEventsResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def get_audit_events_all(
        self,
        params: GetAuditEventsParams | None = None,
    ) -> list[AuditEvent]:
        items: list[AuditEvent] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = GetAuditEventsParams()
            params.cursor = cursor
            response = await self.get_audit_events(params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items


class BotsService:
    async def list_bots(
        self,
        params: ListBotsParams | None = None,
    ) -> ListBotsResponse:
        raise NotImplementedError("Bots.listBots is not implemented")

    async def list_bots_all(
        self,
        params: ListBotsParams | None = None,
    ) -> list[BotResponse]:
        raise NotImplementedError("Bots.listBotsAll is not implemented")

    async def get_bot(
        self,
        id: int,
    ) -> BotResponse:
        raise NotImplementedError("Bots.getBot is not implemented")

    async def get_bot_scopes(
        self,
        id: int,
    ) -> BotScopeCatalog:
        raise NotImplementedError("Bots.getBotScopes is not implemented")

    async def list_bot_tokens(
        self,
        id: int,
        params: ListBotTokensParams | None = None,
    ) -> ListBotTokensResponse:
        raise NotImplementedError("Bots.listBotTokens is not implemented")

    async def list_bot_tokens_all(
        self,
        id: int,
        params: ListBotTokensParams | None = None,
    ) -> list[BotAccessToken]:
        raise NotImplementedError("Bots.listBotTokensAll is not implemented")

    async def list_company_bots(
        self,
        params: ListCompanyBotsParams | None = None,
    ) -> ListCompanyBotsResponse:
        raise NotImplementedError("Bots.listCompanyBots is not implemented")

    async def list_company_bots_all(
        self,
        params: ListCompanyBotsParams | None = None,
    ) -> list[CompanyBotResponse]:
        raise NotImplementedError("Bots.listCompanyBotsAll is not implemented")

    async def get_webhook_events(
        self,
        params: GetWebhookEventsParams | None = None,
    ) -> GetWebhookEventsResponse:
        raise NotImplementedError("Bots.getWebhookEvents is not implemented")

    async def get_webhook_events_all(
        self,
        params: GetWebhookEventsParams | None = None,
    ) -> list[WebhookEvent]:
        raise NotImplementedError("Bots.getWebhookEventsAll is not implemented")

    async def poll_webhook_events(
        self,
        *,
        limit: int | None = 50,
        interval_seconds: float = 5.0,
        created_after: datetime | None = None,
        max_seen_delivery_ids: int = 5_000,
    ) -> AsyncIterator[WebhookEvent]:
        if max_seen_delivery_ids <= 0:
            raise ValueError("max_seen_delivery_ids must be greater than 0")

        effective_created_after = created_after or datetime.now(timezone.utc)
        seen_id_order: deque[str] = deque()
        seen_ids: set[str] = set()

        def remember(id: str) -> bool:
            if id in seen_ids:
                return False
            seen_ids.add(id)
            seen_id_order.append(id)
            while len(seen_id_order) > max_seen_delivery_ids:
                seen_ids.remove(seen_id_order.popleft())
            return True

        while True:
            cursor: str | None = None
            has_next = True
            while has_next:
                response = await self.get_webhook_events(
                    GetWebhookEventsParams(limit=limit, cursor=cursor),
                )
                page_has_recent_events = False
                for event in reversed(response.data):
                    matches_created_after = event.created_at >= effective_created_after
                    if matches_created_after:
                        page_has_recent_events = True
                    if matches_created_after and remember(event.id):
                        yield event
                reported_has_next = getattr(response.meta.paginate, "has_next", None)
                has_next = (bool(response.data) if reported_has_next is None else reported_has_next) and page_has_recent_events
                cursor = response.meta.paginate.next_page
            await asyncio.sleep(interval_seconds)

    async def poll_webhook_payloads(
        self,
        *,
        payload_type: type[TPayload] | tuple[type[TPayload], ...] | None = None,
        limit: int | None = 50,
        interval_seconds: float = 5.0,
        created_after: datetime | None = None,
        max_seen_delivery_ids: int = 5_000,
    ) -> AsyncIterator[WebhookPayloadUnion | TPayload]:
        async for event in self.poll_webhook_events(
            limit=limit,
            interval_seconds=interval_seconds,
            created_after=created_after,
            max_seen_delivery_ids=max_seen_delivery_ids,
        ):
            if payload_type is None or isinstance(event.payload, payload_type):
                yield event.payload

    async def get_webhook_events_stream(
        self) -> WebhookEventsStream:
        raise NotImplementedError("Bots.getWebhookEventsStream is not implemented")

    async def self_recreate_bot_token(
        self) -> BotSelfTokenResponse:
        raise NotImplementedError("Bots.selfRecreateBotToken is not implemented")

    async def create_bot(
        self,
        request: BotCreateRequest,
    ) -> BotCreateResponse:
        raise NotImplementedError("Bots.createBot is not implemented")

    async def recreate_bot_token(
        self,
        id: int,
    ) -> BotCreateResponse:
        raise NotImplementedError("Bots.recreateBotToken is not implemented")

    async def rotate_bot_client_secret(
        self,
        id: int,
    ) -> BotResponse:
        raise NotImplementedError("Bots.rotateBotClientSecret is not implemented")

    async def create_bot_token(
        self,
        id: int,
        request: BotTokenCreateRequest,
    ) -> BotAccessToken:
        raise NotImplementedError("Bots.createBotToken is not implemented")

    async def reissue_bot_token(
        self,
        id: int,
        token_id: int,
    ) -> BotAccessToken:
        raise NotImplementedError("Bots.reissueBotToken is not implemented")

    async def self_update_bot_webhook(
        self,
        request: BotWebhookSelfUpdateRequest,
    ) -> BotSelfResponse:
        raise NotImplementedError("Bots.selfUpdateBotWebhook is not implemented")

    async def update_bot(
        self,
        id: int,
        request: BotUpdateRequest,
    ) -> BotResponse:
        raise NotImplementedError("Bots.updateBot is not implemented")

    async def update_bot_avatar(
        self,
        id: int,
        image: bytes,
    ) -> AvatarData:
        raise NotImplementedError("Bots.updateBotAvatar is not implemented")

    async def update_bot_token(
        self,
        id: int,
        token_id: int,
        request: BotTokenUpdateRequest,
    ) -> BotAccessToken:
        raise NotImplementedError("Bots.updateBotToken is not implemented")

    async def delete_bot(
        self,
        id: int,
    ) -> None:
        raise NotImplementedError("Bots.deleteBot is not implemented")

    async def delete_bot_avatar(
        self,
        id: int,
    ) -> None:
        raise NotImplementedError("Bots.deleteBotAvatar is not implemented")

    async def delete_bot_token(
        self,
        id: int,
        token_id: int,
    ) -> None:
        raise NotImplementedError("Bots.deleteBotToken is not implemented")

    async def delete_webhook_event(
        self,
        id: str,
    ) -> None:
        raise NotImplementedError("Bots.deleteWebhookEvent is not implemented")


class BotsServiceImpl(BotsService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def list_bots(
        self,
        params: ListBotsParams | None = None,
    ) -> ListBotsResponse:
        query: dict[str, str] = {}
        if params is not None and params.query is not None:
            query["query"] = params.query
        if params is not None and params.limit is not None:
            query["limit"] = str(params.limit)
        if params is not None and params.cursor is not None:
            query["cursor"] = params.cursor
        response = await self._client.get(
            "/bots",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(ListBotsResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_bots_all(
        self,
        params: ListBotsParams | None = None,
    ) -> list[BotResponse]:
        items: list[BotResponse] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = ListBotsParams()
            params.cursor = cursor
            response = await self.list_bots(params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items

    async def get_bot(
        self,
        id: int,
    ) -> BotResponse:
        response = await self._client.get(
            f"/bots/{id}",
        )
        match response.status_code:
            case 200:
                return deserialize(BotResponse, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def get_bot_scopes(
        self,
        id: int,
    ) -> BotScopeCatalog:
        response = await self._client.get(
            f"/bots/{id}/scopes",
        )
        match response.status_code:
            case 200:
                return deserialize(BotScopeCatalog, response.json())
            case _:
                raise _error_from_response(response)

    async def list_bot_tokens(
        self,
        id: int,
        params: ListBotTokensParams | None = None,
    ) -> ListBotTokensResponse:
        query: dict[str, str] = {}
        if params is not None and params.limit is not None:
            query["limit"] = str(params.limit)
        if params is not None and params.cursor is not None:
            query["cursor"] = params.cursor
        response = await self._client.get(
            f"/bots/{id}/tokens",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(ListBotTokensResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_bot_tokens_all(
        self,
        id: int,
        params: ListBotTokensParams | None = None,
    ) -> list[BotAccessToken]:
        items: list[BotAccessToken] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = ListBotTokensParams()
            params.cursor = cursor
            response = await self.list_bot_tokens(id, params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items

    async def list_company_bots(
        self,
        params: ListCompanyBotsParams | None = None,
    ) -> ListCompanyBotsResponse:
        query: dict[str, str] = {}
        if params is not None and params.query is not None:
            query["query"] = params.query
        if params is not None and params.limit is not None:
            query["limit"] = str(params.limit)
        if params is not None and params.cursor is not None:
            query["cursor"] = params.cursor
        response = await self._client.get(
            "/company/bots",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(ListCompanyBotsResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_company_bots_all(
        self,
        params: ListCompanyBotsParams | None = None,
    ) -> list[CompanyBotResponse]:
        items: list[CompanyBotResponse] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = ListCompanyBotsParams()
            params.cursor = cursor
            response = await self.list_company_bots(params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items

    async def get_webhook_events(
        self,
        params: GetWebhookEventsParams | None = None,
    ) -> GetWebhookEventsResponse:
        query: dict[str, str] = {}
        if params is not None and params.limit is not None:
            query["limit"] = str(params.limit)
        if params is not None and params.cursor is not None:
            query["cursor"] = params.cursor
        response = await self._client.get(
            "/webhooks/events",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(GetWebhookEventsResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def get_webhook_events_all(
        self,
        params: GetWebhookEventsParams | None = None,
    ) -> list[WebhookEvent]:
        items: list[WebhookEvent] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = GetWebhookEventsParams()
            params.cursor = cursor
            response = await self.get_webhook_events(params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items

    async def get_webhook_events_stream(
        self) -> WebhookEventsStream:
        response = await self._client.get(
            "/webhooks/events/stream",
        )
        match response.status_code:
            case 200:
                return deserialize(WebhookEventsStream, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def self_recreate_bot_token(
        self) -> BotSelfTokenResponse:
        response = await self._client.post(
            "/bot/recreate_token",
        )
        match response.status_code:
            case 200:
                return deserialize(BotSelfTokenResponse, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def create_bot(
        self,
        request: BotCreateRequest,
    ) -> BotCreateResponse:
        response = await self._client.post(
            "/bots",
            json=serialize(request),
        )
        match response.status_code:
            case 201:
                return deserialize(BotCreateResponse, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def recreate_bot_token(
        self,
        id: int,
    ) -> BotCreateResponse:
        response = await self._client.post(
            f"/bots/{id}/recreate_token",
        )
        match response.status_code:
            case 200:
                return deserialize(BotCreateResponse, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def rotate_bot_client_secret(
        self,
        id: int,
    ) -> BotResponse:
        response = await self._client.post(
            f"/bots/{id}/rotate_client_secret",
        )
        match response.status_code:
            case 200:
                return deserialize(BotResponse, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def create_bot_token(
        self,
        id: int,
        request: BotTokenCreateRequest,
    ) -> BotAccessToken:
        response = await self._client.post(
            f"/bots/{id}/tokens",
            json=serialize(request),
        )
        match response.status_code:
            case 201:
                return deserialize(BotAccessToken, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def reissue_bot_token(
        self,
        id: int,
        token_id: int,
    ) -> BotAccessToken:
        response = await self._client.post(
            f"/bots/{id}/tokens/{token_id}/reissue",
        )
        match response.status_code:
            case 200:
                return deserialize(BotAccessToken, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def self_update_bot_webhook(
        self,
        request: BotWebhookSelfUpdateRequest,
    ) -> BotSelfResponse:
        response = await self._client.put(
            "/bot/webhook",
            json=serialize(request),
        )
        match response.status_code:
            case 200:
                return deserialize(BotSelfResponse, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def update_bot(
        self,
        id: int,
        request: BotUpdateRequest,
    ) -> BotResponse:
        response = await self._client.put(
            f"/bots/{id}",
            json=serialize(request),
        )
        match response.status_code:
            case 200:
                return deserialize(BotResponse, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def update_bot_avatar(
        self,
        id: int,
        image: bytes,
    ) -> AvatarData:
        data: dict[str, str] = {}
        response = await self._client.post(
            f"/bots/{id}/avatar",
            data=data,
            files={"image": image},
        )
        match response.status_code:
            case 200:
                return deserialize(AvatarData, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def update_bot_token(
        self,
        id: int,
        token_id: int,
        request: BotTokenUpdateRequest,
    ) -> BotAccessToken:
        response = await self._client.put(
            f"/bots/{id}/tokens/{token_id}",
            json=serialize(request),
        )
        match response.status_code:
            case 200:
                return deserialize(BotAccessToken, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def delete_bot(
        self,
        id: int,
    ) -> None:
        response = await self._client.delete(
            f"/bots/{id}",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def delete_bot_avatar(
        self,
        id: int,
    ) -> None:
        response = await self._client.delete(
            f"/bots/{id}/avatar",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def delete_bot_token(
        self,
        id: int,
        token_id: int,
    ) -> None:
        response = await self._client.delete(
            f"/bots/{id}/tokens/{token_id}",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def delete_webhook_event(
        self,
        id: str,
    ) -> None:
        response = await self._client.delete(
            f"/webhooks/events/{id}",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)


class ChatsService:
    async def list_chats(
        self,
        params: ListChatsParams | None = None,
    ) -> ListChatsResponse:
        raise NotImplementedError("Chats.listChats is not implemented")

    async def list_chats_all(
        self,
        params: ListChatsParams | None = None,
    ) -> list[Chat]:
        raise NotImplementedError("Chats.listChatsAll is not implemented")

    async def get_chat(
        self,
        id: int,
    ) -> Chat:
        raise NotImplementedError("Chats.getChat is not implemented")

    async def download_export(
        self,
        id: int,
    ) -> str:
        raise NotImplementedError("Chats.downloadExport is not implemented")

    async def list_company_chats(
        self,
        params: ListCompanyChatsParams | None = None,
    ) -> ListCompanyChatsResponse:
        raise NotImplementedError("Chats.listCompanyChats is not implemented")

    async def list_company_chats_all(
        self,
        params: ListCompanyChatsParams | None = None,
    ) -> list[Chat]:
        raise NotImplementedError("Chats.listCompanyChatsAll is not implemented")

    async def create_chat(
        self,
        request: ChatCreateRequest,
    ) -> CreateChatResponse:
        raise NotImplementedError("Chats.createChat is not implemented")

    async def request_export(
        self,
        request: ExportRequest,
    ) -> ChatExport:
        raise NotImplementedError("Chats.requestExport is not implemented")

    async def create_video_room_link(
        self,
        request: VideoRoomLinkCreateRequest,
    ) -> VideoRoomLink:
        raise NotImplementedError("Chats.createVideoRoomLink is not implemented")

    async def update_chat(
        self,
        id: int,
        request: ChatUpdateRequest,
    ) -> Chat:
        raise NotImplementedError("Chats.updateChat is not implemented")

    async def archive_chat(
        self,
        id: int,
    ) -> None:
        raise NotImplementedError("Chats.archiveChat is not implemented")

    async def update_chat_avatar(
        self,
        id: int,
        image: bytes,
    ) -> AvatarData:
        raise NotImplementedError("Chats.updateChatAvatar is not implemented")

    async def mark_chat_read(
        self,
        id: int,
    ) -> ChatReadPosition:
        raise NotImplementedError("Chats.markChatRead is not implemented")

    async def unarchive_chat(
        self,
        id: int,
    ) -> None:
        raise NotImplementedError("Chats.unarchiveChat is not implemented")

    async def mark_chat_unread(
        self,
        id: int,
        request: MarkChatUnreadRequest,
    ) -> None:
        raise NotImplementedError("Chats.markChatUnread is not implemented")

    async def delete_chat_avatar(
        self,
        id: int,
    ) -> None:
        raise NotImplementedError("Chats.deleteChatAvatar is not implemented")


class ChatsServiceImpl(ChatsService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def list_chats(
        self,
        params: ListChatsParams | None = None,
    ) -> ListChatsResponse:
        query: dict[str, str] = {}
        if params is not None and params.sort is not None:
            query["sort"] = params.sort
        if params is not None and params.order is not None:
            query["order"] = params.order
        if params is not None and params.availability is not None:
            query["availability"] = params.availability
        if params is not None and params.archived is not None:
            query["archived"] = str(params.archived).lower()
        if params is not None and params.last_message_at_after is not None:
            query["last_message_at_after"] = params.last_message_at_after.isoformat()
        if params is not None and params.last_message_at_before is not None:
            query["last_message_at_before"] = params.last_message_at_before.isoformat()
        if params is not None and params.personal is not None:
            query["personal"] = str(params.personal).lower()
        if params is not None and params.unread is not None:
            query["unread"] = str(params.unread).lower()
        if params is not None and params.limit is not None:
            query["limit"] = str(params.limit)
        if params is not None and params.cursor is not None:
            query["cursor"] = params.cursor
        response = await self._client.get(
            "/chats",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(ListChatsResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_chats_all(
        self,
        params: ListChatsParams | None = None,
    ) -> list[Chat]:
        items: list[Chat] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = ListChatsParams()
            params.cursor = cursor
            response = await self.list_chats(params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items

    async def get_chat(
        self,
        id: int,
    ) -> Chat:
        response = await self._client.get(
            f"/chats/{id}",
        )
        match response.status_code:
            case 200:
                return deserialize(Chat, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def download_export(
        self,
        id: int,
    ) -> str:
        response = await self._client.get(
            f"/chats/exports/{id}",
            follow_redirects=False,
        )
        match response.status_code:
            case 302:
                location = response.headers.get("location")
                if not location:
                    raise RuntimeError(
                        "Missing Location header in redirect response"
                    )
                return location
            case _:
                raise _error_from_response(response)

    async def list_company_chats(
        self,
        params: ListCompanyChatsParams | None = None,
    ) -> ListCompanyChatsResponse:
        query: dict[str, str] = {}
        if params is not None and params.activity is not None:
            query["activity"] = params.activity
        if params is not None and params.limit is not None:
            query["limit"] = str(params.limit)
        if params is not None and params.cursor is not None:
            query["cursor"] = params.cursor
        response = await self._client.get(
            "/company/chats",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(ListCompanyChatsResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_company_chats_all(
        self,
        params: ListCompanyChatsParams | None = None,
    ) -> list[Chat]:
        items: list[Chat] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = ListCompanyChatsParams()
            params.cursor = cursor
            response = await self.list_company_chats(params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items

    async def create_chat(
        self,
        request: ChatCreateRequest,
    ) -> CreateChatResponse:
        response = await self._client.post(
            "/chats",
            json=serialize(request),
        )
        match response.status_code:
            case 201:
                return deserialize(CreateChatResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def request_export(
        self,
        request: ExportRequest,
    ) -> ChatExport:
        response = await self._client.post(
            "/chats/exports",
            headers={"Prefer": "return=representation"},
            json=serialize(request),
        )
        match response.status_code:
            case 202:
                return deserialize(ChatExport, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def create_video_room_link(
        self,
        request: VideoRoomLinkCreateRequest,
    ) -> VideoRoomLink:
        response = await self._client.post(
            "/video_room_links",
            json=serialize(request),
        )
        match response.status_code:
            case 201:
                return deserialize(VideoRoomLink, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def update_chat(
        self,
        id: int,
        request: ChatUpdateRequest,
    ) -> Chat:
        response = await self._client.put(
            f"/chats/{id}",
            json=serialize(request),
        )
        match response.status_code:
            case 200:
                return deserialize(Chat, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def archive_chat(
        self,
        id: int,
    ) -> None:
        response = await self._client.put(
            f"/chats/{id}/archive",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def update_chat_avatar(
        self,
        id: int,
        image: bytes,
    ) -> AvatarData:
        data: dict[str, str] = {}
        response = await self._client.post(
            f"/chats/{id}/avatar",
            data=data,
            files={"image": image},
        )
        match response.status_code:
            case 200:
                return deserialize(AvatarData, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def mark_chat_read(
        self,
        id: int,
    ) -> ChatReadPosition:
        response = await self._client.put(
            f"/chats/{id}/read",
        )
        match response.status_code:
            case 200:
                return deserialize(ChatReadPosition, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def unarchive_chat(
        self,
        id: int,
    ) -> None:
        response = await self._client.put(
            f"/chats/{id}/unarchive",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def mark_chat_unread(
        self,
        id: int,
        request: MarkChatUnreadRequest,
    ) -> None:
        response = await self._client.put(
            f"/chats/{id}/unread",
            json=serialize(request),
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def delete_chat_avatar(
        self,
        id: int,
    ) -> None:
        response = await self._client.delete(
            f"/chats/{id}/avatar",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)


class MembersService:
    async def list_members(
        self,
        id: int,
        params: ListMembersParams | None = None,
    ) -> ListMembersResponse:
        raise NotImplementedError("Members.listMembers is not implemented")

    async def list_members_all(
        self,
        id: int,
        params: ListMembersParams | None = None,
    ) -> list[User]:
        raise NotImplementedError("Members.listMembersAll is not implemented")

    async def add_tags(
        self,
        id: int,
        group_tag_ids: list[int],
    ) -> None:
        raise NotImplementedError("Members.addTags is not implemented")

    async def add_members(
        self,
        id: int,
        request: AddMembersRequest,
    ) -> None:
        raise NotImplementedError("Members.addMembers is not implemented")

    async def update_member_role(
        self,
        id: int,
        user_id: int,
        role: ChatMemberRole,
    ) -> None:
        raise NotImplementedError("Members.updateMemberRole is not implemented")

    async def remove_tag(
        self,
        id: int,
        tag_id: int,
    ) -> None:
        raise NotImplementedError("Members.removeTag is not implemented")

    async def leave_chat(
        self,
        id: int,
    ) -> None:
        raise NotImplementedError("Members.leaveChat is not implemented")

    async def remove_member(
        self,
        id: int,
        user_id: int,
    ) -> None:
        raise NotImplementedError("Members.removeMember is not implemented")


class MembersServiceImpl(MembersService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def list_members(
        self,
        id: int,
        params: ListMembersParams | None = None,
    ) -> ListMembersResponse:
        query: dict[str, str] = {}
        if params is not None and params.role is not None:
            query["role"] = params.role
        if params is not None and params.limit is not None:
            query["limit"] = str(params.limit)
        if params is not None and params.cursor is not None:
            query["cursor"] = params.cursor
        response = await self._client.get(
            f"/chats/{id}/members",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(ListMembersResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_members_all(
        self,
        id: int,
        params: ListMembersParams | None = None,
    ) -> list[User]:
        items: list[User] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = ListMembersParams()
            params.cursor = cursor
            response = await self.list_members(id, params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items

    async def add_tags(
        self,
        id: int,
        group_tag_ids: list[int],
    ) -> None:
        response = await self._client.post(
            f"/chats/{id}/group_tags",
            json={"group_tag_ids": group_tag_ids},
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def add_members(
        self,
        id: int,
        request: AddMembersRequest,
    ) -> None:
        response = await self._client.post(
            f"/chats/{id}/members",
            json=serialize(request),
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def update_member_role(
        self,
        id: int,
        user_id: int,
        role: ChatMemberRole,
    ) -> None:
        response = await self._client.put(
            f"/chats/{id}/members/{user_id}",
            json={"role": role},
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def remove_tag(
        self,
        id: int,
        tag_id: int,
    ) -> None:
        response = await self._client.delete(
            f"/chats/{id}/group_tags/{tag_id}",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def leave_chat(
        self,
        id: int,
    ) -> None:
        response = await self._client.delete(
            f"/chats/{id}/leave",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def remove_member(
        self,
        id: int,
        user_id: int,
    ) -> None:
        response = await self._client.delete(
            f"/chats/{id}/members/{user_id}",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)


class MessagesService:
    async def list_pinned_messages(
        self,
        id: int,
        params: ListPinnedMessagesParams | None = None,
    ) -> ListPinnedMessagesResponse:
        raise NotImplementedError("Messages.listPinnedMessages is not implemented")

    async def list_pinned_messages_all(
        self,
        id: int,
        params: ListPinnedMessagesParams | None = None,
    ) -> list[Message]:
        raise NotImplementedError("Messages.listPinnedMessagesAll is not implemented")

    async def get_message_history(
        self,
        id: int,
    ) -> GetMessageHistoryResponse:
        raise NotImplementedError("Messages.getMessageHistory is not implemented")

    async def list_chat_messages(
        self,
        params: ListChatMessagesParams,
    ) -> ListChatMessagesResponse:
        raise NotImplementedError("Messages.listChatMessages is not implemented")

    async def list_chat_messages_all(
        self,
        params: ListChatMessagesParams,
    ) -> list[Message]:
        raise NotImplementedError("Messages.listChatMessagesAll is not implemented")

    async def get_message(
        self,
        id: int,
    ) -> Message:
        raise NotImplementedError("Messages.getMessage is not implemented")

    async def create_message(
        self,
        request: MessageCreateRequest,
    ) -> Message:
        raise NotImplementedError("Messages.createMessage is not implemented")

    async def unfurl(
        self,
        id: int,
        request: LinkPreviewsRequest,
    ) -> None:
        raise NotImplementedError("Messages.unfurl is not implemented")

    async def pin_message(
        self,
        id: int,
    ) -> None:
        raise NotImplementedError("Messages.pinMessage is not implemented")

    async def update_message(
        self,
        id: int,
        request: MessageUpdateRequest,
    ) -> Message:
        raise NotImplementedError("Messages.updateMessage is not implemented")

    async def delete_message(
        self,
        id: int,
    ) -> None:
        raise NotImplementedError("Messages.deleteMessage is not implemented")

    async def unpin_message(
        self,
        id: int,
    ) -> None:
        raise NotImplementedError("Messages.unpinMessage is not implemented")


class MessagesServiceImpl(MessagesService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def list_pinned_messages(
        self,
        id: int,
        params: ListPinnedMessagesParams | None = None,
    ) -> ListPinnedMessagesResponse:
        query: dict[str, str] = {}
        if params is not None and params.limit is not None:
            query["limit"] = str(params.limit)
        if params is not None and params.cursor is not None:
            query["cursor"] = params.cursor
        response = await self._client.get(
            f"/chats/{id}/pinned_messages",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(ListPinnedMessagesResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_pinned_messages_all(
        self,
        id: int,
        params: ListPinnedMessagesParams | None = None,
    ) -> list[Message]:
        items: list[Message] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = ListPinnedMessagesParams()
            params.cursor = cursor
            response = await self.list_pinned_messages(id, params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items

    async def get_message_history(
        self,
        id: int,
    ) -> GetMessageHistoryResponse:
        response = await self._client.get(
            f"/company/messages/{id}/history",
        )
        match response.status_code:
            case 200:
                return deserialize(GetMessageHistoryResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_chat_messages(
        self,
        params: ListChatMessagesParams,
    ) -> ListChatMessagesResponse:
        query: list[tuple[str, str]] = []
        query.append(("chat_id", str(params.chat_id)))
        if params is not None and params.sort is not None:
            query.append(("sort", params.sort))
        if params is not None and params.order is not None:
            query.append(("order", params.order))
        if params is not None and params.limit is not None:
            query.append(("limit", str(params.limit)))
        if params is not None and params.cursor is not None:
            query.append(("cursor", params.cursor))
        if params is not None and params.after_message_id is not None:
            query.append(("after_message_id", str(params.after_message_id)))
        response = await self._client.get(
            "/messages",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(ListChatMessagesResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_chat_messages_all(
        self,
        params: ListChatMessagesParams,
    ) -> list[Message]:
        items: list[Message] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = ListChatMessagesParams()
            params.cursor = cursor
            response = await self.list_chat_messages(params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items

    async def get_message(
        self,
        id: int,
    ) -> Message:
        response = await self._client.get(
            f"/messages/{id}",
        )
        match response.status_code:
            case 200:
                return deserialize(Message, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def create_message(
        self,
        request: MessageCreateRequest,
    ) -> Message:
        response = await self._client.post(
            "/messages",
            json=serialize(request),
        )
        match response.status_code:
            case 201:
                return deserialize(Message, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def unfurl(
        self,
        id: int,
        request: LinkPreviewsRequest,
    ) -> None:
        response = await self._client.post(
            f"/messages/{id}/link_previews",
            json=serialize(request),
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def pin_message(
        self,
        id: int,
    ) -> None:
        response = await self._client.post(
            f"/messages/{id}/pin",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def update_message(
        self,
        id: int,
        request: MessageUpdateRequest,
    ) -> Message:
        response = await self._client.put(
            f"/messages/{id}",
            json=serialize(request),
        )
        match response.status_code:
            case 200:
                return deserialize(Message, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def delete_message(
        self,
        id: int,
    ) -> None:
        response = await self._client.delete(
            f"/messages/{id}",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def unpin_message(
        self,
        id: int,
    ) -> None:
        response = await self._client.delete(
            f"/messages/{id}/pin",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)


class CompanyService:
    async def get_company(
        self) -> Company:
        raise NotImplementedError("Company.getCompany is not implemented")

    async def get_invite_link(
        self) -> InviteLink:
        raise NotImplementedError("Company.getInviteLink is not implemented")

    async def reissue_invite_link(
        self) -> InviteLink:
        raise NotImplementedError("Company.reissueInviteLink is not implemented")

    async def update_company(
        self,
        request: CompanyUpdateRequest,
    ) -> Company:
        raise NotImplementedError("Company.updateCompany is not implemented")


class CompanyServiceImpl(CompanyService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def get_company(
        self) -> Company:
        response = await self._client.get(
            "/company",
        )
        match response.status_code:
            case 200:
                return deserialize(Company, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def get_invite_link(
        self) -> InviteLink:
        response = await self._client.get(
            "/company/invite_link",
        )
        match response.status_code:
            case 200:
                return deserialize(InviteLink, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def reissue_invite_link(
        self) -> InviteLink:
        response = await self._client.post(
            "/company/invite_link",
        )
        match response.status_code:
            case 200:
                return deserialize(InviteLink, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def update_company(
        self,
        request: CompanyUpdateRequest,
    ) -> Company:
        response = await self._client.put(
            "/company",
            json=serialize(request),
        )
        match response.status_code:
            case 200:
                return deserialize(Company, response.json()["data"])
            case _:
                raise _error_from_response(response)


class CustomPropertiesService:
    async def list_properties(
        self,
        params: ListPropertiesParams,
    ) -> ListPropertiesResponse:
        raise NotImplementedError("Custom Properties.listProperties is not implemented")


class CustomPropertiesServiceImpl(CustomPropertiesService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def list_properties(
        self,
        params: ListPropertiesParams,
    ) -> ListPropertiesResponse:
        query: list[tuple[str, str]] = []
        query.append(("entity_type", params.entity_type))
        response = await self._client.get(
            "/custom_properties",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(ListPropertiesResponse, response.json())
            case _:
                raise _error_from_response(response)


class FilesService:
    async def download_file(
        self,
        id: int,
        params: DownloadFileParams | None = None,
    ) -> bytes:
        raise NotImplementedError("Files.downloadFile is not implemented")

    async def upload_file(
        self,
        direct_url: str,
        request: FileUploadRequest,
    ) -> None:
        raise NotImplementedError("Files.uploadFile is not implemented")

    async def get_upload_params(
        self) -> UploadParams:
        raise NotImplementedError("Files.getUploadParams is not implemented")


class FilesServiceImpl(FilesService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def download_file(
        self,
        id: int,
        params: DownloadFileParams | None = None,
    ) -> bytes:
        query: dict[str, str] = {}
        if params is not None and params.target is not None:
            query["target"] = params.target
        response = await self._client.get(
            f"/files/{id}",
            params=query,
        )
        match response.status_code:
            case 200:
                return response.content
            case _:
                raise _error_from_response(response)

    async def upload_file(
        self,
        direct_url: str,
        request: FileUploadRequest,
    ) -> None:
        data: dict[str, str] = {}
        data["Content-Disposition"] = request.content_disposition
        data["policy"] = request.policy
        data["x-amz-credential"] = request.x_amz_credential
        data["x-amz-algorithm"] = request.x_amz_algorithm
        data["x-amz-date"] = request.x_amz_date
        data["x-amz-signature"] = request.x_amz_signature
        data["key"] = request.key
        if request.acl is not None:
            data["acl"] = request.acl
        if request.bucket is not None:
            data["bucket"] = request.bucket
        async with httpx.AsyncClient() as _no_auth:
            response = await _no_auth.post(
                direct_url,
                data=data,
                files={"file": request.file},
            )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def get_upload_params(
        self) -> UploadParams:
        response = await self._client.post(
            "/uploads",
        )
        match response.status_code:
            case 201:
                return deserialize(UploadParams, response.json())
            case _:
                raise _error_from_response(response)


class DraftsService:
    async def list_drafts(
        self,
        params: ListDraftsParams | None = None,
    ) -> ListDraftsResponse:
        raise NotImplementedError("Drafts.listDrafts is not implemented")

    async def list_drafts_all(
        self,
        params: ListDraftsParams | None = None,
    ) -> list[Draft]:
        raise NotImplementedError("Drafts.listDraftsAll is not implemented")

    async def get_draft(
        self,
        id: int,
    ) -> Draft:
        raise NotImplementedError("Drafts.getDraft is not implemented")

    async def create_draft(
        self,
        request: DraftCreateRequest,
    ) -> Draft:
        raise NotImplementedError("Drafts.createDraft is not implemented")

    async def update_draft(
        self,
        id: int,
        request: DraftUpdateRequest,
    ) -> Draft:
        raise NotImplementedError("Drafts.updateDraft is not implemented")

    async def delete_draft(
        self,
        id: int,
    ) -> None:
        raise NotImplementedError("Drafts.deleteDraft is not implemented")


class DraftsServiceImpl(DraftsService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def list_drafts(
        self,
        params: ListDraftsParams | None = None,
    ) -> ListDraftsResponse:
        query: dict[str, str] = {}
        if params is not None and params.type is not None:
            query["type"] = params.type
        if params is not None and params.entity_type is not None:
            query["entity_type"] = params.entity_type
        if params is not None and params.entity_id is not None:
            query["entity_id"] = str(params.entity_id)
        if params is not None and params.limit is not None:
            query["limit"] = str(params.limit)
        if params is not None and params.cursor is not None:
            query["cursor"] = params.cursor
        response = await self._client.get(
            "/drafts",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(ListDraftsResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_drafts_all(
        self,
        params: ListDraftsParams | None = None,
    ) -> list[Draft]:
        items: list[Draft] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = ListDraftsParams()
            params.cursor = cursor
            response = await self.list_drafts(params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items

    async def get_draft(
        self,
        id: int,
    ) -> Draft:
        response = await self._client.get(
            f"/drafts/{id}",
        )
        match response.status_code:
            case 200:
                return deserialize(Draft, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def create_draft(
        self,
        request: DraftCreateRequest,
    ) -> Draft:
        response = await self._client.post(
            "/drafts",
            json=serialize(request),
        )
        match response.status_code:
            case 201:
                return deserialize(Draft, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def update_draft(
        self,
        id: int,
        request: DraftUpdateRequest,
    ) -> Draft:
        response = await self._client.put(
            f"/drafts/{id}",
            json=serialize(request),
        )
        match response.status_code:
            case 200:
                return deserialize(Draft, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def delete_draft(
        self,
        id: int,
    ) -> None:
        response = await self._client.delete(
            f"/drafts/{id}",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)


class GroupTagsService:
    async def list_tags(
        self,
        params: ListTagsParams | None = None,
    ) -> ListTagsResponse:
        raise NotImplementedError("Group tags.listTags is not implemented")

    async def list_tags_all(
        self,
        params: ListTagsParams | None = None,
    ) -> list[GroupTag]:
        raise NotImplementedError("Group tags.listTagsAll is not implemented")

    async def get_tag(
        self,
        id: int,
    ) -> GroupTag:
        raise NotImplementedError("Group tags.getTag is not implemented")

    async def get_tag_users(
        self,
        id: int,
        params: GetTagUsersParams | None = None,
    ) -> GetTagUsersResponse:
        raise NotImplementedError("Group tags.getTagUsers is not implemented")

    async def get_tag_users_all(
        self,
        id: int,
        params: GetTagUsersParams | None = None,
    ) -> list[User]:
        raise NotImplementedError("Group tags.getTagUsersAll is not implemented")

    async def create_tag(
        self,
        request: GroupTagRequest,
    ) -> GroupTag:
        raise NotImplementedError("Group tags.createTag is not implemented")

    async def update_tag(
        self,
        id: int,
        request: GroupTagRequest,
    ) -> GroupTag:
        raise NotImplementedError("Group tags.updateTag is not implemented")

    async def delete_tag(
        self,
        id: int,
    ) -> None:
        raise NotImplementedError("Group tags.deleteTag is not implemented")


class GroupTagsServiceImpl(GroupTagsService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def list_tags(
        self,
        params: ListTagsParams | None = None,
    ) -> ListTagsResponse:
        query: list[tuple[str, str]] = []
        if params is not None and params.names is not None:
            for v in params.names:
                query.append(("names[]", str(v)))
        if params is not None and params.limit is not None:
            query.append(("limit", str(params.limit)))
        if params is not None and params.cursor is not None:
            query.append(("cursor", params.cursor))
        response = await self._client.get(
            "/group_tags",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(ListTagsResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_tags_all(
        self,
        params: ListTagsParams | None = None,
    ) -> list[GroupTag]:
        items: list[GroupTag] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = ListTagsParams()
            params.cursor = cursor
            response = await self.list_tags(params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items

    async def get_tag(
        self,
        id: int,
    ) -> GroupTag:
        response = await self._client.get(
            f"/group_tags/{id}",
        )
        match response.status_code:
            case 200:
                return deserialize(GroupTag, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def get_tag_users(
        self,
        id: int,
        params: GetTagUsersParams | None = None,
    ) -> GetTagUsersResponse:
        query: dict[str, str] = {}
        if params is not None and params.limit is not None:
            query["limit"] = str(params.limit)
        if params is not None and params.cursor is not None:
            query["cursor"] = params.cursor
        response = await self._client.get(
            f"/group_tags/{id}/users",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(GetTagUsersResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def get_tag_users_all(
        self,
        id: int,
        params: GetTagUsersParams | None = None,
    ) -> list[User]:
        items: list[User] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = GetTagUsersParams()
            params.cursor = cursor
            response = await self.get_tag_users(id, params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items

    async def create_tag(
        self,
        request: GroupTagRequest,
    ) -> GroupTag:
        response = await self._client.post(
            "/group_tags",
            json=serialize(request),
        )
        match response.status_code:
            case 201:
                return deserialize(GroupTag, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def update_tag(
        self,
        id: int,
        request: GroupTagRequest,
    ) -> GroupTag:
        response = await self._client.put(
            f"/group_tags/{id}",
            json=serialize(request),
        )
        match response.status_code:
            case 200:
                return deserialize(GroupTag, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def delete_tag(
        self,
        id: int,
    ) -> None:
        response = await self._client.delete(
            f"/group_tags/{id}",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)


class ImportantMessagesService:
    async def list_important_messages(
        self,
        params: ListImportantMessagesParams | None = None,
    ) -> ListImportantMessagesResponse:
        raise NotImplementedError("Important messages.listImportantMessages is not implemented")

    async def list_important_messages_all(
        self,
        params: ListImportantMessagesParams | None = None,
    ) -> list[Message]:
        raise NotImplementedError("Important messages.listImportantMessagesAll is not implemented")

    async def add_message_to_important(
        self,
        message_id: int,
    ) -> None:
        raise NotImplementedError("Important messages.addMessageToImportant is not implemented")

    async def remove_message_from_important(
        self,
        id: int,
    ) -> None:
        raise NotImplementedError("Important messages.removeMessageFromImportant is not implemented")


class ImportantMessagesServiceImpl(ImportantMessagesService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def list_important_messages(
        self,
        params: ListImportantMessagesParams | None = None,
    ) -> ListImportantMessagesResponse:
        query: dict[str, str] = {}
        if params is not None and params.limit is not None:
            query["limit"] = str(params.limit)
        if params is not None and params.cursor is not None:
            query["cursor"] = params.cursor
        response = await self._client.get(
            "/important_messages",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(ListImportantMessagesResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_important_messages_all(
        self,
        params: ListImportantMessagesParams | None = None,
    ) -> list[Message]:
        items: list[Message] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = ListImportantMessagesParams()
            params.cursor = cursor
            response = await self.list_important_messages(params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items

    async def add_message_to_important(
        self,
        message_id: int,
    ) -> None:
        response = await self._client.post(
            "/important_messages",
            json={"message_id": message_id},
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def remove_message_from_important(
        self,
        id: int,
    ) -> None:
        response = await self._client.delete(
            f"/important_messages/{id}",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)


class ReactionsService:
    async def list_reactions(
        self,
        id: int,
        params: ListReactionsParams | None = None,
    ) -> ListReactionsResponse:
        raise NotImplementedError("Reactions.listReactions is not implemented")

    async def list_reactions_all(
        self,
        id: int,
        params: ListReactionsParams | None = None,
    ) -> list[Reaction]:
        raise NotImplementedError("Reactions.listReactionsAll is not implemented")

    async def add_reaction(
        self,
        id: int,
        request: ReactionRequest,
    ) -> Reaction:
        raise NotImplementedError("Reactions.addReaction is not implemented")

    async def remove_reaction(
        self,
        id: int,
        params: RemoveReactionParams | None = None,
    ) -> None:
        raise NotImplementedError("Reactions.removeReaction is not implemented")


class ReactionsServiceImpl(ReactionsService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def list_reactions(
        self,
        id: int,
        params: ListReactionsParams | None = None,
    ) -> ListReactionsResponse:
        query: dict[str, str] = {}
        if params is not None and params.limit is not None:
            query["limit"] = str(params.limit)
        if params is not None and params.cursor is not None:
            query["cursor"] = params.cursor
        response = await self._client.get(
            f"/messages/{id}/reactions",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(ListReactionsResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_reactions_all(
        self,
        id: int,
        params: ListReactionsParams | None = None,
    ) -> list[Reaction]:
        items: list[Reaction] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = ListReactionsParams()
            params.cursor = cursor
            response = await self.list_reactions(id, params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items

    async def add_reaction(
        self,
        id: int,
        request: ReactionRequest,
    ) -> Reaction:
        response = await self._client.post(
            f"/messages/{id}/reactions",
            json=serialize(request),
        )
        match response.status_code:
            case 201:
                return deserialize(Reaction, response.json())
            case _:
                raise _error_from_response(response)

    async def remove_reaction(
        self,
        id: int,
        params: RemoveReactionParams | None = None,
    ) -> None:
        query: dict[str, str] = {}
        if params is not None and params.code is not None:
            query["code"] = params.code
        if params is not None and params.name is not None:
            query["name"] = params.name
        response = await self._client.delete(
            f"/messages/{id}/reactions",
            params=query,
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)


class ReadMembersService:
    async def list_read_members(
        self,
        id: int,
        params: ListReadMembersParams | None = None,
    ) -> ListReadMembersResponse:
        raise NotImplementedError("Read members.listReadMembers is not implemented")

    async def list_read_members_all(
        self,
        id: int,
        params: ListReadMembersParams | None = None,
    ) -> list[int]:
        raise NotImplementedError("Read members.listReadMembersAll is not implemented")


class ReadMembersServiceImpl(ReadMembersService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def list_read_members(
        self,
        id: int,
        params: ListReadMembersParams | None = None,
    ) -> ListReadMembersResponse:
        query: dict[str, str] = {}
        if params is not None and params.limit is not None:
            query["limit"] = str(params.limit)
        if params is not None and params.cursor is not None:
            query["cursor"] = params.cursor
        response = await self._client.get(
            f"/messages/{id}/read_member_ids",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(ListReadMembersResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_read_members_all(
        self,
        id: int,
        params: ListReadMembersParams | None = None,
    ) -> list[int]:
        items: list[int] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = ListReadMembersParams()
            params.cursor = cursor
            response = await self.list_read_members(id, params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items


class ThreadsService:
    async def list_threads(
        self,
        params: ListThreadsParams | None = None,
    ) -> ListThreadsResponse:
        raise NotImplementedError("Threads.listThreads is not implemented")

    async def list_threads_all(
        self,
        params: ListThreadsParams | None = None,
    ) -> list[Thread]:
        raise NotImplementedError("Threads.listThreadsAll is not implemented")

    async def get_thread(
        self,
        id: int,
    ) -> Thread:
        raise NotImplementedError("Threads.getThread is not implemented")

    async def create_thread(
        self,
        id: int,
    ) -> Thread:
        raise NotImplementedError("Threads.createThread is not implemented")

    async def create_standalone_thread(
        self) -> Thread:
        raise NotImplementedError("Threads.createStandaloneThread is not implemented")


class ThreadsServiceImpl(ThreadsService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def list_threads(
        self,
        params: ListThreadsParams | None = None,
    ) -> ListThreadsResponse:
        query: dict[str, str] = {}
        if params is not None and params.last_message_at_after is not None:
            query["last_message_at_after"] = params.last_message_at_after.isoformat()
        if params is not None and params.last_message_at_before is not None:
            query["last_message_at_before"] = params.last_message_at_before.isoformat()
        if params is not None and params.unread is not None:
            query["unread"] = str(params.unread).lower()
        if params is not None and params.limit is not None:
            query["limit"] = str(params.limit)
        if params is not None and params.cursor is not None:
            query["cursor"] = params.cursor
        response = await self._client.get(
            "/threads",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(ListThreadsResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_threads_all(
        self,
        params: ListThreadsParams | None = None,
    ) -> list[Thread]:
        items: list[Thread] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = ListThreadsParams()
            params.cursor = cursor
            response = await self.list_threads(params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items

    async def get_thread(
        self,
        id: int,
    ) -> Thread:
        response = await self._client.get(
            f"/threads/{id}",
        )
        match response.status_code:
            case 200:
                return deserialize(Thread, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def create_thread(
        self,
        id: int,
    ) -> Thread:
        response = await self._client.post(
            f"/messages/{id}/thread",
        )
        match response.status_code:
            case 201:
                return deserialize(Thread, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def create_standalone_thread(
        self) -> Thread:
        response = await self._client.post(
            "/threads",
        )
        match response.status_code:
            case 201:
                return deserialize(Thread, response.json()["data"])
            case _:
                raise _error_from_response(response)


class OAuthService:
    async def get_token_info(
        self) -> AccessTokenInfo:
        raise NotImplementedError("OAuth.getTokenInfo is not implemented")

    async def revoke_token(
        self,
        request: OAuthRevokeRequest,
    ) -> None:
        raise NotImplementedError("OAuth.revokeToken is not implemented")

    async def exchange_token(
        self,
        request: OAuthTokenRequest,
    ) -> OAuthToken:
        raise NotImplementedError("OAuth.exchangeToken is not implemented")


class OAuthServiceImpl(OAuthService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def get_token_info(
        self) -> AccessTokenInfo:
        response = await self._client.get(
            "/oauth/token/info",
        )
        match response.status_code:
            case 200:
                return deserialize(AccessTokenInfo, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def revoke_token(
        self,
        request: OAuthRevokeRequest,
    ) -> None:
        response = await self._client.post(
            "/oauth/revoke",
            data=_form_data(serialize(request)),
        )
        match response.status_code:
            case 200:
                return
            case _:
                raise _error_from_response(response)

    async def exchange_token(
        self,
        request: OAuthTokenRequest,
    ) -> OAuthToken:
        async with httpx.AsyncClient(base_url=self._client.base_url) as _no_auth:
            response = await _no_auth.post(
                "/oauth/token",
                data=_form_data(serialize(request)),
            )
        match response.status_code:
            case 200:
                return deserialize(OAuthToken, response.json())
            case _:
                raise _error_from_response(response)


class ProfileService:
    async def get_profile(
        self) -> User:
        raise NotImplementedError("Profile.getProfile is not implemented")

    async def get_status(
        self) -> UserStatus:
        raise NotImplementedError("Profile.getStatus is not implemented")

    async def update_profile(
        self,
        request: ProfileUpdateRequest,
    ) -> User:
        raise NotImplementedError("Profile.updateProfile is not implemented")

    async def update_profile_avatar(
        self,
        image: bytes,
    ) -> AvatarData:
        raise NotImplementedError("Profile.updateProfileAvatar is not implemented")

    async def update_status(
        self,
        request: StatusUpdateRequest,
    ) -> UserStatus:
        raise NotImplementedError("Profile.updateStatus is not implemented")

    async def delete_profile_avatar(
        self) -> None:
        raise NotImplementedError("Profile.deleteProfileAvatar is not implemented")

    async def delete_status(
        self) -> None:
        raise NotImplementedError("Profile.deleteStatus is not implemented")

    async def get_token_info(
        self) -> AccessTokenInfo:
        raise NotImplementedError("Profile.getTokenInfo is not implemented")


class ProfileServiceImpl(ProfileService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def get_profile(
        self) -> User:
        response = await self._client.get(
            "/profile",
        )
        match response.status_code:
            case 200:
                return deserialize(User, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def get_status(
        self) -> UserStatus:
        response = await self._client.get(
            "/profile/status",
        )
        match response.status_code:
            case 200:
                return deserialize(UserStatus, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def update_profile(
        self,
        request: ProfileUpdateRequest,
    ) -> User:
        response = await self._client.put(
            "/profile",
            json=serialize(request),
        )
        match response.status_code:
            case 200:
                return deserialize(User, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def update_profile_avatar(
        self,
        image: bytes,
    ) -> AvatarData:
        data: dict[str, str] = {}
        response = await self._client.post(
            "/profile/avatar",
            data=data,
            files={"image": image},
        )
        match response.status_code:
            case 200:
                return deserialize(AvatarData, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def update_status(
        self,
        request: StatusUpdateRequest,
    ) -> UserStatus:
        response = await self._client.put(
            "/profile/status",
            json=serialize(request),
        )
        match response.status_code:
            case 200:
                return deserialize(UserStatus, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def delete_profile_avatar(
        self) -> None:
        response = await self._client.delete(
            "/profile/avatar",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def delete_status(
        self) -> None:
        response = await self._client.delete(
            "/profile/status",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def get_token_info(
        self) -> AccessTokenInfo:
        response = await self._client.get(
            "/oauth/token/info",
        )
        match response.status_code:
            case 200:
                return deserialize(AccessTokenInfo, response.json()["data"])
            case _:
                raise _error_from_response(response)


class SearchService:
    async def search_chats(
        self,
        params: SearchChatsParams | None = None,
    ) -> SearchChatsResponse:
        raise NotImplementedError("Search.searchChats is not implemented")

    async def search_chats_all(
        self,
        params: SearchChatsParams | None = None,
    ) -> list[Chat]:
        raise NotImplementedError("Search.searchChatsAll is not implemented")

    async def search_messages(
        self,
        params: SearchMessagesParams | None = None,
    ) -> SearchMessagesResponse:
        raise NotImplementedError("Search.searchMessages is not implemented")

    async def search_messages_all(
        self,
        params: SearchMessagesParams | None = None,
    ) -> list[Message]:
        raise NotImplementedError("Search.searchMessagesAll is not implemented")

    async def search_users(
        self,
        params: SearchUsersParams | None = None,
    ) -> SearchUsersResponse:
        raise NotImplementedError("Search.searchUsers is not implemented")

    async def search_users_all(
        self,
        params: SearchUsersParams | None = None,
    ) -> list[User]:
        raise NotImplementedError("Search.searchUsersAll is not implemented")


class SearchServiceImpl(SearchService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def search_chats(
        self,
        params: SearchChatsParams | None = None,
    ) -> SearchChatsResponse:
        query: dict[str, str] = {}
        if params is not None and params.query is not None:
            query["query"] = params.query
        if params is not None and params.limit is not None:
            query["limit"] = str(params.limit)
        if params is not None and params.cursor is not None:
            query["cursor"] = params.cursor
        if params is not None and params.order is not None:
            query["order"] = params.order
        if params is not None and params.created_from is not None:
            query["created_from"] = params.created_from.isoformat()
        if params is not None and params.created_to is not None:
            query["created_to"] = params.created_to.isoformat()
        if params is not None and params.active is not None:
            query["active"] = str(params.active).lower()
        if params is not None and params.chat_subtype is not None:
            query["chat_subtype"] = params.chat_subtype
        if params is not None and params.personal is not None:
            query["personal"] = str(params.personal).lower()
        response = await self._client.get(
            "/search/chats",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(SearchChatsResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def search_chats_all(
        self,
        params: SearchChatsParams | None = None,
    ) -> list[Chat]:
        items: list[Chat] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = SearchChatsParams()
            params.cursor = cursor
            response = await self.search_chats(params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items

    async def search_messages(
        self,
        params: SearchMessagesParams | None = None,
    ) -> SearchMessagesResponse:
        query: list[tuple[str, str]] = []
        if params is not None and params.query is not None:
            query.append(("query", params.query))
        if params is not None and params.limit is not None:
            query.append(("limit", str(params.limit)))
        if params is not None and params.cursor is not None:
            query.append(("cursor", params.cursor))
        if params is not None and params.order is not None:
            query.append(("order", params.order))
        if params is not None and params.sort is not None:
            query.append(("sort", params.sort))
        if params is not None and params.created_from is not None:
            query.append(("created_from", params.created_from.isoformat()))
        if params is not None and params.created_to is not None:
            query.append(("created_to", params.created_to.isoformat()))
        if params is not None and params.chat_ids is not None:
            for v in params.chat_ids:
                query.append(("chat_ids[]", str(v)))
        if params is not None and params.user_ids is not None:
            for v in params.user_ids:
                query.append(("user_ids[]", str(v)))
        if params is not None and params.active is not None:
            query.append(("active", str(params.active).lower()))
        response = await self._client.get(
            "/search/messages",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(SearchMessagesResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def search_messages_all(
        self,
        params: SearchMessagesParams | None = None,
    ) -> list[Message]:
        items: list[Message] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = SearchMessagesParams()
            params.cursor = cursor
            response = await self.search_messages(params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items

    async def search_users(
        self,
        params: SearchUsersParams | None = None,
    ) -> SearchUsersResponse:
        query: list[tuple[str, str]] = []
        if params is not None and params.query is not None:
            query.append(("query", params.query))
        if params is not None and params.limit is not None:
            query.append(("limit", str(params.limit)))
        if params is not None and params.cursor is not None:
            query.append(("cursor", params.cursor))
        if params is not None and params.sort is not None:
            query.append(("sort", params.sort))
        if params is not None and params.order is not None:
            query.append(("order", params.order))
        if params is not None and params.created_from is not None:
            query.append(("created_from", params.created_from.isoformat()))
        if params is not None and params.created_to is not None:
            query.append(("created_to", params.created_to.isoformat()))
        if params is not None and params.company_roles is not None:
            for v in params.company_roles:
                query.append(("company_roles[]", str(v)))
        response = await self._client.get(
            "/search/users",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(SearchUsersResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def search_users_all(
        self,
        params: SearchUsersParams | None = None,
    ) -> list[User]:
        items: list[User] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = SearchUsersParams()
            params.cursor = cursor
            response = await self.search_users(params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items


class TasksService:
    async def list_tasks(
        self,
        params: ListTasksParams | None = None,
    ) -> ListTasksResponse:
        raise NotImplementedError("Tasks.listTasks is not implemented")

    async def list_tasks_all(
        self,
        params: ListTasksParams | None = None,
    ) -> list[Task]:
        raise NotImplementedError("Tasks.listTasksAll is not implemented")

    async def get_task(
        self,
        id: int,
    ) -> Task:
        raise NotImplementedError("Tasks.getTask is not implemented")

    async def create_task(
        self,
        request: TaskCreateRequest,
    ) -> Task:
        raise NotImplementedError("Tasks.createTask is not implemented")

    async def update_task(
        self,
        id: int,
        request: TaskUpdateRequest,
    ) -> Task:
        raise NotImplementedError("Tasks.updateTask is not implemented")

    async def delete_task(
        self,
        id: int,
    ) -> None:
        raise NotImplementedError("Tasks.deleteTask is not implemented")


class TasksServiceImpl(TasksService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def list_tasks(
        self,
        params: ListTasksParams | None = None,
    ) -> ListTasksResponse:
        query: list[tuple[str, str]] = []
        if params is not None and params.status is not None:
            query.append(("status", params.status))
        if params is not None and params.chat_ids is not None:
            for v in params.chat_ids:
                query.append(("chat_ids[]", str(v)))
        if params is not None and params.performer_ids is not None:
            for v in params.performer_ids:
                query.append(("performer_ids[]", str(v)))
        if params is not None and params.author_id is not None:
            query.append(("author_id", str(params.author_id)))
        if params is not None and params.limit is not None:
            query.append(("limit", str(params.limit)))
        if params is not None and params.cursor is not None:
            query.append(("cursor", params.cursor))
        response = await self._client.get(
            "/tasks",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(ListTasksResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_tasks_all(
        self,
        params: ListTasksParams | None = None,
    ) -> list[Task]:
        items: list[Task] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = ListTasksParams()
            params.cursor = cursor
            response = await self.list_tasks(params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items

    async def get_task(
        self,
        id: int,
    ) -> Task:
        response = await self._client.get(
            f"/tasks/{id}",
        )
        match response.status_code:
            case 200:
                return deserialize(Task, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def create_task(
        self,
        request: TaskCreateRequest,
    ) -> Task:
        response = await self._client.post(
            "/tasks",
            json=serialize(request),
        )
        match response.status_code:
            case 201:
                return deserialize(Task, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def update_task(
        self,
        id: int,
        request: TaskUpdateRequest,
    ) -> Task:
        response = await self._client.put(
            f"/tasks/{id}",
            json=serialize(request),
        )
        match response.status_code:
            case 200:
                return deserialize(Task, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def delete_task(
        self,
        id: int,
    ) -> None:
        response = await self._client.delete(
            f"/tasks/{id}",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)


class UsersService:
    async def list_users(
        self,
        params: ListUsersParams | None = None,
    ) -> ListUsersResponse:
        raise NotImplementedError("Users.listUsers is not implemented")

    async def list_users_all(
        self,
        params: ListUsersParams | None = None,
    ) -> list[User]:
        raise NotImplementedError("Users.listUsersAll is not implemented")

    async def get_user(
        self,
        id: int,
    ) -> User:
        raise NotImplementedError("Users.getUser is not implemented")

    async def get_user_status(
        self,
        user_id: int,
    ) -> UserStatus:
        raise NotImplementedError("Users.getUserStatus is not implemented")

    async def create_user(
        self,
        request: UserCreateRequest,
    ) -> User:
        raise NotImplementedError("Users.createUser is not implemented")

    async def update_user(
        self,
        id: int,
        request: UserUpdateRequest,
    ) -> User:
        raise NotImplementedError("Users.updateUser is not implemented")

    async def update_user_avatar(
        self,
        user_id: int,
        image: bytes,
    ) -> AvatarData:
        raise NotImplementedError("Users.updateUserAvatar is not implemented")

    async def update_user_status(
        self,
        user_id: int,
        request: StatusUpdateRequest,
    ) -> UserStatus:
        raise NotImplementedError("Users.updateUserStatus is not implemented")

    async def delete_user(
        self,
        id: int,
    ) -> None:
        raise NotImplementedError("Users.deleteUser is not implemented")

    async def delete_user_avatar(
        self,
        user_id: int,
    ) -> None:
        raise NotImplementedError("Users.deleteUserAvatar is not implemented")

    async def delete_user_status(
        self,
        user_id: int,
    ) -> None:
        raise NotImplementedError("Users.deleteUserStatus is not implemented")


class UsersServiceImpl(UsersService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def list_users(
        self,
        params: ListUsersParams | None = None,
    ) -> ListUsersResponse:
        query: dict[str, str] = {}
        if params is not None and params.query is not None:
            query["query"] = params.query
        if params is not None and params.limit is not None:
            query["limit"] = str(params.limit)
        if params is not None and params.cursor is not None:
            query["cursor"] = params.cursor
        response = await self._client.get(
            "/users",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(ListUsersResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def list_users_all(
        self,
        params: ListUsersParams | None = None,
    ) -> list[User]:
        items: list[User] = []
        cursor: str | None = None
        has_next = True
        while has_next:
            if params is None:
                params = ListUsersParams()
            params.cursor = cursor
            response = await self.list_users(params=params)
            items.extend(response.data)
            if not response.data:
                break
            cursor = response.meta.paginate.next_page
            reported_has_next = getattr(response.meta.paginate, "has_next", None)
            has_next = True if reported_has_next is None else reported_has_next
        return items

    async def get_user(
        self,
        id: int,
    ) -> User:
        response = await self._client.get(
            f"/users/{id}",
        )
        match response.status_code:
            case 200:
                return deserialize(User, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def get_user_status(
        self,
        user_id: int,
    ) -> UserStatus:
        response = await self._client.get(
            f"/users/{user_id}/status",
        )
        match response.status_code:
            case 200:
                return deserialize(UserStatus, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def create_user(
        self,
        request: UserCreateRequest,
    ) -> User:
        response = await self._client.post(
            "/users",
            json=serialize(request),
        )
        match response.status_code:
            case 201:
                return deserialize(User, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def update_user(
        self,
        id: int,
        request: UserUpdateRequest,
    ) -> User:
        response = await self._client.put(
            f"/users/{id}",
            json=serialize(request),
        )
        match response.status_code:
            case 200:
                return deserialize(User, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def update_user_avatar(
        self,
        user_id: int,
        image: bytes,
    ) -> AvatarData:
        data: dict[str, str] = {}
        response = await self._client.post(
            f"/users/{user_id}/avatar",
            data=data,
            files={"image": image},
        )
        match response.status_code:
            case 200:
                return deserialize(AvatarData, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def update_user_status(
        self,
        user_id: int,
        request: StatusUpdateRequest,
    ) -> UserStatus:
        response = await self._client.put(
            f"/users/{user_id}/status",
            json=serialize(request),
        )
        match response.status_code:
            case 200:
                return deserialize(UserStatus, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def delete_user(
        self,
        id: int,
    ) -> None:
        response = await self._client.delete(
            f"/users/{id}",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def delete_user_avatar(
        self,
        user_id: int,
    ) -> None:
        response = await self._client.delete(
            f"/users/{user_id}/avatar",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def delete_user_status(
        self,
        user_id: int,
    ) -> None:
        response = await self._client.delete(
            f"/users/{user_id}/status",
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)


class ViewsService:
    async def submit_view_response(
        self,
        view_id: str,
        request: SubmitViewResponseRequest,
    ) -> SubmitViewResponseResult:
        raise NotImplementedError("Views.submitViewResponse is not implemented")

    async def open_view(
        self,
        request: OpenViewRequest,
    ) -> OpenViewResult:
        raise NotImplementedError("Views.openView is not implemented")


class ViewsServiceImpl(ViewsService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def submit_view_response(
        self,
        view_id: str,
        request: SubmitViewResponseRequest,
    ) -> SubmitViewResponseResult:
        response = await self._client.post(
            f"/views/{view_id}/submit_response",
            json=serialize(request),
        )
        match response.status_code:
            case 200:
                return deserialize(SubmitViewResponseResult, response.json())
            case _:
                raise _error_from_response(response)

    async def open_view(
        self,
        request: OpenViewRequest,
    ) -> OpenViewResult:
        response = await self._client.post(
            "/views/open",
            json=serialize(request),
        )
        match response.status_code:
            case 201:
                return deserialize(OpenViewResult, response.json())
            case _:
                raise _error_from_response(response)


# Deprecated: CommonService is kept for backward compatibility — use the new service(s).
class CommonService:
    async def get_upload_params(
        self) -> UploadParams:
        raise NotImplementedError("Common.getUploadParams is not implemented")

    async def upload_file(
        self,
        direct_url: str,
        request: FileUploadRequest,
    ) -> None:
        raise NotImplementedError("Common.uploadFile is not implemented")

    async def list_properties(
        self,
        params: ListPropertiesParams,
    ) -> ListPropertiesResponse:
        raise NotImplementedError("Common.listProperties is not implemented")

    async def request_export(
        self,
        request: ExportRequest,
    ) -> ChatExport:
        raise NotImplementedError("Common.requestExport is not implemented")

    async def download_export(
        self,
        id: int,
    ) -> str:
        raise NotImplementedError("Common.downloadExport is not implemented")


class CommonServiceImpl(CommonService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def get_upload_params(
        self) -> UploadParams:
        response = await self._client.post(
            "/uploads",
        )
        match response.status_code:
            case 201:
                return deserialize(UploadParams, response.json())
            case _:
                raise _error_from_response(response)

    async def upload_file(
        self,
        direct_url: str,
        request: FileUploadRequest,
    ) -> None:
        data: dict[str, str] = {}
        data["Content-Disposition"] = request.content_disposition
        data["policy"] = request.policy
        data["x-amz-credential"] = request.x_amz_credential
        data["x-amz-algorithm"] = request.x_amz_algorithm
        data["x-amz-date"] = request.x_amz_date
        data["x-amz-signature"] = request.x_amz_signature
        data["key"] = request.key
        if request.acl is not None:
            data["acl"] = request.acl
        if request.bucket is not None:
            data["bucket"] = request.bucket
        async with httpx.AsyncClient() as _no_auth:
            response = await _no_auth.post(
                direct_url,
                data=data,
                files={"file": request.file},
            )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)

    async def list_properties(
        self,
        params: ListPropertiesParams,
    ) -> ListPropertiesResponse:
        query: list[tuple[str, str]] = []
        query.append(("entity_type", params.entity_type))
        response = await self._client.get(
            "/custom_properties",
            params=query,
        )
        match response.status_code:
            case 200:
                return deserialize(ListPropertiesResponse, response.json())
            case _:
                raise _error_from_response(response)

    async def request_export(
        self,
        request: ExportRequest,
    ) -> ChatExport:
        response = await self._client.post(
            "/chats/exports",
            headers={"Prefer": "return=representation"},
            json=serialize(request),
        )
        match response.status_code:
            case 202:
                return deserialize(ChatExport, response.json()["data"])
            case _:
                raise _error_from_response(response)

    async def download_export(
        self,
        id: int,
    ) -> str:
        response = await self._client.get(
            f"/chats/exports/{id}",
            follow_redirects=False,
        )
        match response.status_code:
            case 302:
                location = response.headers.get("location")
                if not location:
                    raise RuntimeError(
                        "Missing Location header in redirect response"
                    )
                return location
            case _:
                raise _error_from_response(response)


# Deprecated: LinkPreviewsService is kept for backward compatibility — use the new service(s).
class LinkPreviewsService:
    async def create_link_previews(
        self,
        id: int,
        request: LinkPreviewsRequest,
    ) -> None:
        raise NotImplementedError("Link Previews.createLinkPreviews is not implemented")


class LinkPreviewsServiceImpl(LinkPreviewsService):
    def __init__(self, client: httpx.AsyncClient) -> None:
        self._client = client

    async def create_link_previews(
        self,
        id: int,
        request: LinkPreviewsRequest,
    ) -> None:
        response = await self._client.post(
            f"/messages/{id}/link_previews",
            json=serialize(request),
        )
        match response.status_code:
            case 204:
                return
            case _:
                raise _error_from_response(response)


PACHCA_API_URL = "https://api.pachca.com/api/shared/v1"


class PachcaClient:
    def __init__(self, token: str, base_url: str = PACHCA_API_URL, app_functions: AppFunctionsService | None = None, apps: AppsService | None = None, bots: BotsService | None = None, chats: ChatsService | None = None, common: CommonService | None = None, company: CompanyService | None = None, custom_properties: CustomPropertiesService | None = None, drafts: DraftsService | None = None, files: FilesService | None = None, group_tags: GroupTagsService | None = None, important_messages: ImportantMessagesService | None = None, link_previews: LinkPreviewsService | None = None, members: MembersService | None = None, messages: MessagesService | None = None, oauth: OAuthService | None = None, profile: ProfileService | None = None, reactions: ReactionsService | None = None, read_members: ReadMembersService | None = None, search: SearchService | None = None, security: SecurityService | None = None, tasks: TasksService | None = None, threads: ThreadsService | None = None, users: UsersService | None = None, views: ViewsService | None = None) -> None:
        self._client = httpx.AsyncClient(
            base_url=base_url,
            headers={"Authorization": f"Bearer {token}"},
            transport=RetryTransport(httpx.AsyncHTTPTransport()),
        )
        self.app_functions: AppFunctionsService = app_functions or AppFunctionsServiceImpl(self._client)
        self.apps: AppsService = apps or AppsServiceImpl(self._client)
        self.bots: BotsService = bots or BotsServiceImpl(self._client)
        self.chats: ChatsService = chats or ChatsServiceImpl(self._client)
        self.common: CommonService = common or CommonServiceImpl(self._client)
        self.company: CompanyService = company or CompanyServiceImpl(self._client)
        self.custom_properties: CustomPropertiesService = custom_properties or CustomPropertiesServiceImpl(self._client)
        self.drafts: DraftsService = drafts or DraftsServiceImpl(self._client)
        self.files: FilesService = files or FilesServiceImpl(self._client)
        self.group_tags: GroupTagsService = group_tags or GroupTagsServiceImpl(self._client)
        self.important_messages: ImportantMessagesService = important_messages or ImportantMessagesServiceImpl(self._client)
        self.link_previews: LinkPreviewsService = link_previews or LinkPreviewsServiceImpl(self._client)
        self.members: MembersService = members or MembersServiceImpl(self._client)
        self.messages: MessagesService = messages or MessagesServiceImpl(self._client)
        self.oauth: OAuthService = oauth or OAuthServiceImpl(self._client)
        self.profile: ProfileService = profile or ProfileServiceImpl(self._client)
        self.reactions: ReactionsService = reactions or ReactionsServiceImpl(self._client)
        self.read_members: ReadMembersService = read_members or ReadMembersServiceImpl(self._client)
        self.search: SearchService = search or SearchServiceImpl(self._client)
        self.security: SecurityService = security or SecurityServiceImpl(self._client)
        self.tasks: TasksService = tasks or TasksServiceImpl(self._client)
        self.threads: ThreadsService = threads or ThreadsServiceImpl(self._client)
        self.users: UsersService = users or UsersServiceImpl(self._client)
        self.views: ViewsService = views or ViewsServiceImpl(self._client)

    async def close(self) -> None:
        await self._client.aclose()

    @classmethod
    def from_client(
        cls,
        client: httpx.AsyncClient,
        app_functions: AppFunctionsService | None = None,
        apps: AppsService | None = None,
        bots: BotsService | None = None,
        chats: ChatsService | None = None,
        common: CommonService | None = None,
        company: CompanyService | None = None,
        custom_properties: CustomPropertiesService | None = None,
        drafts: DraftsService | None = None,
        files: FilesService | None = None,
        group_tags: GroupTagsService | None = None,
        important_messages: ImportantMessagesService | None = None,
        link_previews: LinkPreviewsService | None = None,
        members: MembersService | None = None,
        messages: MessagesService | None = None,
        oauth: OAuthService | None = None,
        profile: ProfileService | None = None,
        reactions: ReactionsService | None = None,
        read_members: ReadMembersService | None = None,
        search: SearchService | None = None,
        security: SecurityService | None = None,
        tasks: TasksService | None = None,
        threads: ThreadsService | None = None,
        users: UsersService | None = None,
        views: ViewsService | None = None,
    ) -> "PachcaClient":
        self = cls.__new__(cls)
        self._client = client
        self.app_functions: AppFunctionsService = app_functions or AppFunctionsServiceImpl(client)
        self.apps: AppsService = apps or AppsServiceImpl(client)
        self.bots: BotsService = bots or BotsServiceImpl(client)
        self.chats: ChatsService = chats or ChatsServiceImpl(client)
        self.common: CommonService = common or CommonServiceImpl(client)
        self.company: CompanyService = company or CompanyServiceImpl(client)
        self.custom_properties: CustomPropertiesService = custom_properties or CustomPropertiesServiceImpl(client)
        self.drafts: DraftsService = drafts or DraftsServiceImpl(client)
        self.files: FilesService = files or FilesServiceImpl(client)
        self.group_tags: GroupTagsService = group_tags or GroupTagsServiceImpl(client)
        self.important_messages: ImportantMessagesService = important_messages or ImportantMessagesServiceImpl(client)
        self.link_previews: LinkPreviewsService = link_previews or LinkPreviewsServiceImpl(client)
        self.members: MembersService = members or MembersServiceImpl(client)
        self.messages: MessagesService = messages or MessagesServiceImpl(client)
        self.oauth: OAuthService = oauth or OAuthServiceImpl(client)
        self.profile: ProfileService = profile or ProfileServiceImpl(client)
        self.reactions: ReactionsService = reactions or ReactionsServiceImpl(client)
        self.read_members: ReadMembersService = read_members or ReadMembersServiceImpl(client)
        self.search: SearchService = search or SearchServiceImpl(client)
        self.security: SecurityService = security or SecurityServiceImpl(client)
        self.tasks: TasksService = tasks or TasksServiceImpl(client)
        self.threads: ThreadsService = threads or ThreadsServiceImpl(client)
        self.users: UsersService = users or UsersServiceImpl(client)
        self.views: ViewsService = views or ViewsServiceImpl(client)
        return self

    @classmethod
    def stub(
        cls,
        app_functions: AppFunctionsService | None = None,
        apps: AppsService | None = None,
        bots: BotsService | None = None,
        chats: ChatsService | None = None,
        common: CommonService | None = None,
        company: CompanyService | None = None,
        custom_properties: CustomPropertiesService | None = None,
        drafts: DraftsService | None = None,
        files: FilesService | None = None,
        group_tags: GroupTagsService | None = None,
        important_messages: ImportantMessagesService | None = None,
        link_previews: LinkPreviewsService | None = None,
        members: MembersService | None = None,
        messages: MessagesService | None = None,
        oauth: OAuthService | None = None,
        profile: ProfileService | None = None,
        reactions: ReactionsService | None = None,
        read_members: ReadMembersService | None = None,
        search: SearchService | None = None,
        security: SecurityService | None = None,
        tasks: TasksService | None = None,
        threads: ThreadsService | None = None,
        users: UsersService | None = None,
        views: ViewsService | None = None,
    ) -> "PachcaClient":
        self = cls.__new__(cls)
        self._client = None
        self.app_functions = app_functions or AppFunctionsService()
        self.apps = apps or AppsService()
        self.bots = bots or BotsService()
        self.chats = chats or ChatsService()
        self.common = common or CommonService()
        self.company = company or CompanyService()
        self.custom_properties = custom_properties or CustomPropertiesService()
        self.drafts = drafts or DraftsService()
        self.files = files or FilesService()
        self.group_tags = group_tags or GroupTagsService()
        self.important_messages = important_messages or ImportantMessagesService()
        self.link_previews = link_previews or LinkPreviewsService()
        self.members = members or MembersService()
        self.messages = messages or MessagesService()
        self.oauth = oauth or OAuthService()
        self.profile = profile or ProfileService()
        self.reactions = reactions or ReactionsService()
        self.read_members = read_members or ReadMembersService()
        self.search = search or SearchService()
        self.security = security or SecurityService()
        self.tasks = tasks or TasksService()
        self.threads = threads or ThreadsService()
        self.users = users or UsersService()
        self.views = views or ViewsService()
        return self

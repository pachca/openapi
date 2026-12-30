@file:Suppress("DEPRECATION")
package com.pachca.sdk

import io.ktor.client.*
import io.ktor.client.call.*
import io.ktor.client.plugins.*
import io.ktor.client.plugins.auth.*
import io.ktor.client.plugins.auth.providers.*
import io.ktor.client.plugins.contentnegotiation.*
import io.ktor.client.request.*
import io.ktor.client.request.forms.*
import io.ktor.client.statement.*
import io.ktor.http.*
import io.ktor.serialization.kotlinx.json.*
import io.ktor.util.AttributeKey
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.mapNotNull
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.io.Closeable
import java.time.OffsetDateTime
import kotlin.time.Duration
import kotlin.time.Duration.Companion.seconds

internal val pachcaJson = Json { explicitNulls = false; ignoreUnknownKeys = true }

/** A form body (application/x-www-form-urlencoded): the fields go by their wire names, empty ones are left out. */
internal fun formParameters(element: JsonElement): Parameters = Parameters.build {
    (element as? JsonObject)?.forEach { (key, value) ->
        if (value is JsonPrimitive && value !is JsonNull) append(key, value.content)
    }
}

/**
 * An error body is either {"errors": [...]} or the OAuth form {"error", "error_description"},
 * which also comes with 400 and 403 (insufficient_scope, invalid_grant). The body decides the class.
 * An empty body or one that is not JSON gives an ApiError with no errors. The status code stays in statusCode.
 */
internal suspend fun errorFromResponse(response: HttpResponse): Exception {
    val text = response.bodyAsText()
    val element = runCatching { pachcaJson.parseToJsonElement(text) }.getOrNull()
    val code = (element as? JsonObject)?.get("error") as? JsonPrimitive
    if (element is JsonObject && element["errors"] == null && code != null && code.isString) {
        val description = element["error_description"] as? JsonPrimitive
        return OAuthError(error = OAuthErrorCode(code.content), errorDescription = description?.content ?: "")
    }
    val decoded = runCatching { pachcaJson.decodeFromString(ApiError.serializer(), text) }.getOrNull()
    return decoded?.copy(statusCode = response.status.value)
        ?: ApiError(errors = emptyList(), statusCode = response.status.value)
}

/** The authorization link and the PKCE pair of the OAuth flow. */
object PachcaOAuth {
    const val AUTHORIZE_URL = "https://app.pachca.com/apps/authorize"

    /** Keep [codeVerifier] until the code exchange, put [codeChallenge] into the link. */
    data class Pkce(val codeVerifier: String, val codeChallenge: String)

    /** A random code verifier and its SHA-256 challenge. */
    fun createPkce(): Pkce {
        val bytes = ByteArray(32).also { java.security.SecureRandom().nextBytes(it) }
        val encoder = java.util.Base64.getUrlEncoder().withoutPadding()
        val verifier = encoder.encodeToString(bytes)
        val digest = java.security.MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray(Charsets.US_ASCII))
        return Pkce(verifier, encoder.encodeToString(digest))
    }

    /** The authorization link for a message button: the consent screen with PKCE (S256). */
    fun buildAuthorizeUrl(
        clientId: String,
        redirectUri: String,
        state: String,
        codeChallenge: String,
        authorizeUrl: String = AUTHORIZE_URL,
    ): String {
        val query = listOf(
            "client_id" to clientId,
            "redirect_uri" to redirectUri,
            "response_type" to "code",
            "state" to state,
            "code_challenge" to codeChallenge,
            "code_challenge_method" to "S256",
        ).joinToString("&") { (key, value) -> "$key=${java.net.URLEncoder.encode(value, "UTF-8")}" }
        return "$authorizeUrl?$query"
    }
}

/** Marks a request that takes no token, such as the upload to storage. */
internal val PachcaNoAuth = AttributeKey<Unit>("PachcaNoAuth")

private val PachcaNoAuthInstalled = AttributeKey<Unit>("PachcaNoAuthInstalled")

/**
 * A request marked [PachcaNoAuth] goes without `Authorization`, whoever set it: `defaultRequest`
 * adds the header after the request block, so it is taken off in the send pipeline.
 */
internal fun dropAuthorizationOfNoAuthRequests(client: HttpClient) {
    if (client.attributes.contains(PachcaNoAuthInstalled)) return
    client.attributes.put(PachcaNoAuthInstalled, Unit)
    client.sendPipeline.intercept(HttpSendPipeline.Before) {
        if (context.attributes.contains(PachcaNoAuth)) context.headers.remove(HttpHeaders.Authorization)
    }
}

interface AppFunctionsService {
    suspend fun listAppFunctions(appId: String): ListAppFunctionsResponse {
        throw NotImplementedError("App functions.listAppFunctions is not implemented")
    }

    suspend fun readAppFunction(
        appId: String,
        fn: String,
        args: String? = null,
    ): Any {
        throw NotImplementedError("App functions.readAppFunction is not implemented")
    }

    suspend fun searchAppFunctions(appId: String, query: String): SearchAppFunctionsResponse {
        throw NotImplementedError("App functions.searchAppFunctions is not implemented")
    }

    suspend fun callAppFunction(
        appId: String,
        fn: String,
        request: AppFunctionCallRequest,
    ): Any {
        throw NotImplementedError("App functions.callAppFunction is not implemented")
    }
}

class AppFunctionsServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : AppFunctionsService {
    override suspend fun listAppFunctions(appId: String): ListAppFunctionsResponse {
        val response = client.get("$baseUrl/app_functions/$appId")
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun readAppFunction(
        appId: String,
        fn: String,
        args: String?,
    ): Any {
        val response = client.get("$baseUrl/app_functions/$appId/$fn") {
            args?.let { parameter("args", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun searchAppFunctions(appId: String, query: String): SearchAppFunctionsResponse {
        val response = client.get("$baseUrl/app_functions/$appId/search") {
            parameter("query", query)
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun callAppFunction(
        appId: String,
        fn: String,
        request: AppFunctionCallRequest,
    ): Any {
        val response = client.post("$baseUrl/app_functions/$appId/$fn") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }
}

interface AppsService {
    suspend fun listApps(): ListAppsResponse {
        throw NotImplementedError("Apps.listApps is not implemented")
    }

    suspend fun getApp(id: String): PachcaApp {
        throw NotImplementedError("Apps.getApp is not implemented")
    }

    suspend fun getAppAccess(id: String): AppAccess {
        throw NotImplementedError("Apps.getAppAccess is not implemented")
    }

    suspend fun listAppAudiences(id: String): ListAppAudiencesResponse {
        throw NotImplementedError("Apps.listAppAudiences is not implemented")
    }

    suspend fun listAppBots(id: String): ListAppBotsResponse {
        throw NotImplementedError("Apps.listAppBots is not implemented")
    }

    suspend fun listAppConnectors(id: String): ListAppConnectorsResponse {
        throw NotImplementedError("Apps.listAppConnectors is not implemented")
    }

    suspend fun listAppFunctionContracts(id: String): ListAppFunctionContractsResponse {
        throw NotImplementedError("Apps.listAppFunctionContracts is not implemented")
    }

    suspend fun getAppDependencies(id: String): GetAppDependenciesResponse {
        throw NotImplementedError("Apps.getAppDependencies is not implemented")
    }

    suspend fun getAppLimits(id: String): AppLimits {
        throw NotImplementedError("Apps.getAppLimits is not implemented")
    }

    suspend fun listAppLogs(id: String, n: Int? = null): ListAppLogsResponse {
        throw NotImplementedError("Apps.listAppLogs is not implemented")
    }

    suspend fun listAppSchedules(id: String): ListAppSchedulesResponse {
        throw NotImplementedError("Apps.listAppSchedules is not implemented")
    }

    suspend fun listAppSecrets(id: String): ListAppSecretsResponse {
        throw NotImplementedError("Apps.listAppSecrets is not implemented")
    }

    suspend fun getAppSource(id: String): AppSource {
        throw NotImplementedError("Apps.getAppSource is not implemented")
    }

    suspend fun searchApps(query: String): SearchAppsResponse {
        throw NotImplementedError("Apps.searchApps is not implemented")
    }

    suspend fun createApp(request: AppCreateRequest): PachcaApp {
        throw NotImplementedError("Apps.createApp is not implemented")
    }

    suspend fun cancelAppSchedule(id: String, scheduleId: String) {
        throw NotImplementedError("Apps.cancelAppSchedule is not implemented")
    }

    suspend fun pauseAppSchedule(id: String, scheduleId: String) {
        throw NotImplementedError("Apps.pauseAppSchedule is not implemented")
    }

    suspend fun resumeAppSchedule(id: String, scheduleId: String) {
        throw NotImplementedError("Apps.resumeAppSchedule is not implemented")
    }

    suspend fun stopAppSchedule(id: String, scheduleId: String) {
        throw NotImplementedError("Apps.stopAppSchedule is not implemented")
    }

    suspend fun createAppVersion(id: String, request: AppVersionRequest): AppRelease {
        throw NotImplementedError("Apps.createAppVersion is not implemented")
    }

    suspend fun updateApp(id: String, request: AppUpdateRequest): PachcaApp {
        throw NotImplementedError("Apps.updateApp is not implemented")
    }

    suspend fun updateAppAccess(id: String, rules: List<AppAudienceRule>): AppAccess {
        throw NotImplementedError("Apps.updateAppAccess is not implemented")
    }

    suspend fun updateAppAudience(
        id: String,
        name: String,
        rules: List<AppAudienceRule>,
    ): UpdateAppAudienceResponse {
        throw NotImplementedError("Apps.updateAppAudience is not implemented")
    }

    suspend fun setAppBot(
        id: String,
        name: String,
        request: AppBotRequest,
    ) {
        throw NotImplementedError("Apps.setAppBot is not implemented")
    }

    suspend fun setAppConnector(
        id: String,
        name: String,
        request: AppConnectorRequest,
    ) {
        throw NotImplementedError("Apps.setAppConnector is not implemented")
    }

    suspend fun setAppSecret(
        id: String,
        name: String,
        value: String,
    ) {
        throw NotImplementedError("Apps.setAppSecret is not implemented")
    }

    suspend fun deleteApp(id: String) {
        throw NotImplementedError("Apps.deleteApp is not implemented")
    }

    suspend fun deleteAppBot(id: String, name: String) {
        throw NotImplementedError("Apps.deleteAppBot is not implemented")
    }

    suspend fun deleteAppConnector(id: String, name: String) {
        throw NotImplementedError("Apps.deleteAppConnector is not implemented")
    }

    suspend fun deleteAppSecret(id: String, name: String) {
        throw NotImplementedError("Apps.deleteAppSecret is not implemented")
    }
}

class AppsServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : AppsService {
    override suspend fun listApps(): ListAppsResponse {
        val response = client.get("$baseUrl/apps")
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun getApp(id: String): PachcaApp {
        val response = client.get("$baseUrl/apps/$id")
        return when (response.status.value) {
            200 -> response.body<PachcaAppDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun getAppAccess(id: String): AppAccess {
        val response = client.get("$baseUrl/apps/$id/access")
        return when (response.status.value) {
            200 -> response.body<AppAccessDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listAppAudiences(id: String): ListAppAudiencesResponse {
        val response = client.get("$baseUrl/apps/$id/audiences")
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listAppBots(id: String): ListAppBotsResponse {
        val response = client.get("$baseUrl/apps/$id/bots")
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listAppConnectors(id: String): ListAppConnectorsResponse {
        val response = client.get("$baseUrl/apps/$id/connectors")
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listAppFunctionContracts(id: String): ListAppFunctionContractsResponse {
        val response = client.get("$baseUrl/apps/$id/contract")
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun getAppDependencies(id: String): GetAppDependenciesResponse {
        val response = client.get("$baseUrl/apps/$id/dependencies")
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun getAppLimits(id: String): AppLimits {
        val response = client.get("$baseUrl/apps/$id/limits")
        return when (response.status.value) {
            200 -> response.body<AppLimitsDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listAppLogs(id: String, n: Int?): ListAppLogsResponse {
        val response = client.get("$baseUrl/apps/$id/logs") {
            n?.let { parameter("n", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listAppSchedules(id: String): ListAppSchedulesResponse {
        val response = client.get("$baseUrl/apps/$id/schedules")
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listAppSecrets(id: String): ListAppSecretsResponse {
        val response = client.get("$baseUrl/apps/$id/secrets")
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun getAppSource(id: String): AppSource {
        val response = client.get("$baseUrl/apps/$id/source")
        return when (response.status.value) {
            200 -> response.body<AppSourceDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun searchApps(query: String): SearchAppsResponse {
        val response = client.get("$baseUrl/apps/search") {
            parameter("query", query)
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun createApp(request: AppCreateRequest): PachcaApp {
        val response = client.post("$baseUrl/apps") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            201 -> response.body<PachcaAppDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun cancelAppSchedule(id: String, scheduleId: String) {
        val response = client.post("$baseUrl/apps/$id/schedules/$scheduleId/cancel")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun pauseAppSchedule(id: String, scheduleId: String) {
        val response = client.post("$baseUrl/apps/$id/schedules/$scheduleId/pause")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun resumeAppSchedule(id: String, scheduleId: String) {
        val response = client.post("$baseUrl/apps/$id/schedules/$scheduleId/resume")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun stopAppSchedule(id: String, scheduleId: String) {
        val response = client.post("$baseUrl/apps/$id/schedules/$scheduleId/stop")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun createAppVersion(id: String, request: AppVersionRequest): AppRelease {
        val response = client.post("$baseUrl/apps/$id/versions") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            200 -> response.body<AppReleaseDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun updateApp(id: String, request: AppUpdateRequest): PachcaApp {
        val response = client.put("$baseUrl/apps/$id") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            200 -> response.body<PachcaAppDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun updateAppAccess(id: String, rules: List<AppAudienceRule>): AppAccess {
        val response = client.put("$baseUrl/apps/$id/access") {
            contentType(ContentType.Application.Json)
            setBody(AppAccessRequest(rules = rules))
        }
        return when (response.status.value) {
            200 -> response.body<AppAccessDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun updateAppAudience(
        id: String,
        name: String,
        rules: List<AppAudienceRule>,
    ): UpdateAppAudienceResponse {
        val response = client.put("$baseUrl/apps/$id/audiences/$name") {
            contentType(ContentType.Application.Json)
            setBody(AppAudienceRequest(rules = rules))
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun setAppBot(
        id: String,
        name: String,
        request: AppBotRequest,
    ) {
        val response = client.put("$baseUrl/apps/$id/bots/$name") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun setAppConnector(
        id: String,
        name: String,
        request: AppConnectorRequest,
    ) {
        val response = client.put("$baseUrl/apps/$id/connectors/$name") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun setAppSecret(
        id: String,
        name: String,
        value: String,
    ) {
        val response = client.put("$baseUrl/apps/$id/secrets/$name") {
            contentType(ContentType.Application.Json)
            setBody(AppSecretRequest(value = value))
        }
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun deleteApp(id: String) {
        val response = client.delete("$baseUrl/apps/$id")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun deleteAppBot(id: String, name: String) {
        val response = client.delete("$baseUrl/apps/$id/bots/$name")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun deleteAppConnector(id: String, name: String) {
        val response = client.delete("$baseUrl/apps/$id/connectors/$name")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun deleteAppSecret(id: String, name: String) {
        val response = client.delete("$baseUrl/apps/$id/secrets/$name")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }
}

interface SecurityService {
    suspend fun getAuditEvents(
        startTime: OffsetDateTime? = null,
        endTime: OffsetDateTime? = null,
        eventKey: AuditEventKey? = null,
        actorId: String? = null,
        actorType: String? = null,
        entityId: String? = null,
        entityType: String? = null,
        limit: Int? = null,
        cursor: String? = null,
    ): GetAuditEventsResponse {
        throw NotImplementedError("Security.getAuditEvents is not implemented")
    }

    suspend fun getAuditEventsAll(
        startTime: OffsetDateTime? = null,
        endTime: OffsetDateTime? = null,
        eventKey: AuditEventKey? = null,
        actorId: String? = null,
        actorType: String? = null,
        entityId: String? = null,
        entityType: String? = null,
        limit: Int? = null,
    ): List<AuditEvent> {
        throw NotImplementedError("Security.getAuditEventsAll is not implemented")
    }
}

class SecurityServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : SecurityService {
    override suspend fun getAuditEvents(
        startTime: OffsetDateTime?,
        endTime: OffsetDateTime?,
        eventKey: AuditEventKey?,
        actorId: String?,
        actorType: String?,
        entityId: String?,
        entityType: String?,
        limit: Int?,
        cursor: String?,
    ): GetAuditEventsResponse {
        val response = client.get("$baseUrl/audit_events") {
            startTime?.let { parameter("start_time", it.toString()) }
            endTime?.let { parameter("end_time", it.toString()) }
            eventKey?.let { parameter("event_key", it.value) }
            actorId?.let { parameter("actor_id", it) }
            actorType?.let { parameter("actor_type", it) }
            entityId?.let { parameter("entity_id", it) }
            entityType?.let { parameter("entity_type", it) }
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun getAuditEventsAll(
        startTime: OffsetDateTime?,
        endTime: OffsetDateTime?,
        eventKey: AuditEventKey?,
        actorId: String?,
        actorType: String?,
        entityId: String?,
        entityType: String?,
        limit: Int?,
    ): List<AuditEvent> {
        val items = mutableListOf<AuditEvent>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = getAuditEvents(
                startTime = startTime,
                endTime = endTime,
                eventKey = eventKey,
                actorId = actorId,
                actorType = actorType,
                entityId = entityId,
                entityType = entityType,
                limit = limit,
                cursor = cursor,
            )
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?: true
        }
        return items
    }
}

interface BotsService {
    suspend fun listBots(
        query: String? = null,
        limit: Int? = null,
        cursor: String? = null,
    ): ListBotsResponse {
        throw NotImplementedError("Bots.listBots is not implemented")
    }

    suspend fun listBotsAll(query: String? = null, limit: Int? = null): List<BotResponse> {
        throw NotImplementedError("Bots.listBotsAll is not implemented")
    }

    suspend fun getBot(id: Int): BotResponse {
        throw NotImplementedError("Bots.getBot is not implemented")
    }

    suspend fun getBotScopes(id: Int): BotScopeCatalog {
        throw NotImplementedError("Bots.getBotScopes is not implemented")
    }

    suspend fun listBotTokens(
        id: Int,
        limit: Int? = null,
        cursor: String? = null,
    ): ListBotTokensResponse {
        throw NotImplementedError("Bots.listBotTokens is not implemented")
    }

    suspend fun listBotTokensAll(id: Int, limit: Int? = null): List<BotAccessToken> {
        throw NotImplementedError("Bots.listBotTokensAll is not implemented")
    }

    suspend fun listCompanyBots(
        query: String? = null,
        limit: Int? = null,
        cursor: String? = null,
    ): ListCompanyBotsResponse {
        throw NotImplementedError("Bots.listCompanyBots is not implemented")
    }

    suspend fun listCompanyBotsAll(query: String? = null, limit: Int? = null): List<CompanyBotResponse> {
        throw NotImplementedError("Bots.listCompanyBotsAll is not implemented")
    }

    suspend fun getWebhookEvents(limit: Int? = null, cursor: String? = null): GetWebhookEventsResponse {
        throw NotImplementedError("Bots.getWebhookEvents is not implemented")
    }

    suspend fun getWebhookEventsAll(limit: Int? = null): List<WebhookEvent> {
        throw NotImplementedError("Bots.getWebhookEventsAll is not implemented")
    }

    suspend fun getWebhookEventsStream(): WebhookEventsStream {
        throw NotImplementedError("Bots.getWebhookEventsStream is not implemented")
    }

    suspend fun selfRecreateBotToken(): BotSelfTokenResponse {
        throw NotImplementedError("Bots.selfRecreateBotToken is not implemented")
    }

    suspend fun createBot(request: BotCreateRequest): BotCreateResponse {
        throw NotImplementedError("Bots.createBot is not implemented")
    }

    suspend fun recreateBotToken(id: Int): BotCreateResponse {
        throw NotImplementedError("Bots.recreateBotToken is not implemented")
    }

    suspend fun rotateBotClientSecret(id: Int): BotResponse {
        throw NotImplementedError("Bots.rotateBotClientSecret is not implemented")
    }

    suspend fun createBotToken(id: Int, request: BotTokenCreateRequest): BotAccessToken {
        throw NotImplementedError("Bots.createBotToken is not implemented")
    }

    suspend fun reissueBotToken(id: Int, tokenId: Long): BotAccessToken {
        throw NotImplementedError("Bots.reissueBotToken is not implemented")
    }

    suspend fun selfUpdateBotWebhook(request: BotWebhookSelfUpdateRequest): BotSelfResponse {
        throw NotImplementedError("Bots.selfUpdateBotWebhook is not implemented")
    }

    suspend fun updateBot(id: Int, request: BotUpdateRequest): BotResponse {
        throw NotImplementedError("Bots.updateBot is not implemented")
    }

    suspend fun updateBotAvatar(id: Int, image: ByteArray): AvatarData {
        throw NotImplementedError("Bots.updateBotAvatar is not implemented")
    }

    suspend fun updateBotToken(
        id: Int,
        tokenId: Long,
        request: BotTokenUpdateRequest,
    ): BotAccessToken {
        throw NotImplementedError("Bots.updateBotToken is not implemented")
    }

    suspend fun deleteBot(id: Int) {
        throw NotImplementedError("Bots.deleteBot is not implemented")
    }

    suspend fun deleteBotAvatar(id: Int) {
        throw NotImplementedError("Bots.deleteBotAvatar is not implemented")
    }

    suspend fun deleteBotToken(id: Int, tokenId: Long) {
        throw NotImplementedError("Bots.deleteBotToken is not implemented")
    }

    suspend fun deleteWebhookEvent(id: String) {
        throw NotImplementedError("Bots.deleteWebhookEvent is not implemented")
    }
}

class BotsServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : BotsService {
    override suspend fun listBots(
        query: String?,
        limit: Int?,
        cursor: String?,
    ): ListBotsResponse {
        val response = client.get("$baseUrl/bots") {
            query?.let { parameter("query", it) }
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listBotsAll(query: String?, limit: Int?): List<BotResponse> {
        val items = mutableListOf<BotResponse>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = listBots(query = query, limit = limit, cursor = cursor)
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?: true
        }
        return items
    }

    override suspend fun getBot(id: Int): BotResponse {
        val response = client.get("$baseUrl/bots/$id")
        return when (response.status.value) {
            200 -> response.body<BotResponseDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun getBotScopes(id: Int): BotScopeCatalog {
        val response = client.get("$baseUrl/bots/$id/scopes")
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listBotTokens(
        id: Int,
        limit: Int?,
        cursor: String?,
    ): ListBotTokensResponse {
        val response = client.get("$baseUrl/bots/$id/tokens") {
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listBotTokensAll(id: Int, limit: Int?): List<BotAccessToken> {
        val items = mutableListOf<BotAccessToken>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = listBotTokens(id = id, limit = limit, cursor = cursor)
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?: true
        }
        return items
    }

    override suspend fun listCompanyBots(
        query: String?,
        limit: Int?,
        cursor: String?,
    ): ListCompanyBotsResponse {
        val response = client.get("$baseUrl/company/bots") {
            query?.let { parameter("query", it) }
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listCompanyBotsAll(query: String?, limit: Int?): List<CompanyBotResponse> {
        val items = mutableListOf<CompanyBotResponse>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = listCompanyBots(query = query, limit = limit, cursor = cursor)
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?: true
        }
        return items
    }

    override suspend fun getWebhookEvents(limit: Int?, cursor: String?): GetWebhookEventsResponse {
        val response = client.get("$baseUrl/webhooks/events") {
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun getWebhookEventsAll(limit: Int?): List<WebhookEvent> {
        val items = mutableListOf<WebhookEvent>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = getWebhookEvents(limit = limit, cursor = cursor)
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?: true
        }
        return items
    }

    override suspend fun getWebhookEventsStream(): WebhookEventsStream {
        val response = client.get("$baseUrl/webhooks/events/stream")
        return when (response.status.value) {
            200 -> response.body<WebhookEventsStreamDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun selfRecreateBotToken(): BotSelfTokenResponse {
        val response = client.post("$baseUrl/bot/recreate_token")
        return when (response.status.value) {
            200 -> response.body<BotSelfTokenResponseDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun createBot(request: BotCreateRequest): BotCreateResponse {
        val response = client.post("$baseUrl/bots") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            201 -> response.body<BotCreateResponseDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun recreateBotToken(id: Int): BotCreateResponse {
        val response = client.post("$baseUrl/bots/$id/recreate_token")
        return when (response.status.value) {
            200 -> response.body<BotCreateResponseDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun rotateBotClientSecret(id: Int): BotResponse {
        val response = client.post("$baseUrl/bots/$id/rotate_client_secret")
        return when (response.status.value) {
            200 -> response.body<BotResponseDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun createBotToken(id: Int, request: BotTokenCreateRequest): BotAccessToken {
        val response = client.post("$baseUrl/bots/$id/tokens") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            201 -> response.body<BotAccessTokenDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun reissueBotToken(id: Int, tokenId: Long): BotAccessToken {
        val response = client.post("$baseUrl/bots/$id/tokens/$tokenId/reissue")
        return when (response.status.value) {
            200 -> response.body<BotAccessTokenDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun selfUpdateBotWebhook(request: BotWebhookSelfUpdateRequest): BotSelfResponse {
        val response = client.put("$baseUrl/bot/webhook") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            200 -> response.body<BotSelfResponseDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun updateBot(id: Int, request: BotUpdateRequest): BotResponse {
        val response = client.put("$baseUrl/bots/$id") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            200 -> response.body<BotResponseDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun updateBotAvatar(id: Int, image: ByteArray): AvatarData {
        val response = client.submitFormWithBinaryData(
            "$baseUrl/bots/$id/avatar",
            formData {
                append("image", image, Headers.build {
                    append(HttpHeaders.ContentDisposition, "filename=\"image\"")
                })
            },
        )
        return when (response.status.value) {
            200 -> response.body<AvatarDataDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun updateBotToken(
        id: Int,
        tokenId: Long,
        request: BotTokenUpdateRequest,
    ): BotAccessToken {
        val response = client.put("$baseUrl/bots/$id/tokens/$tokenId") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            200 -> response.body<BotAccessTokenDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun deleteBot(id: Int) {
        val response = client.delete("$baseUrl/bots/$id")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun deleteBotAvatar(id: Int) {
        val response = client.delete("$baseUrl/bots/$id/avatar")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun deleteBotToken(id: Int, tokenId: Long) {
        val response = client.delete("$baseUrl/bots/$id/tokens/$tokenId")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun deleteWebhookEvent(id: String) {
        val response = client.delete("$baseUrl/webhooks/events/$id")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }
}

fun BotsService.pollWebhookEvents(
    limit: Int? = 50,
    interval: Duration = 5.seconds,
    createdAfter: OffsetDateTime? = null,
    maxSeenDeliveryIds: Int = 5_000,
): Flow<WebhookEvent> = flow {
    require(maxSeenDeliveryIds > 0) { "maxSeenDeliveryIds must be greater than 0" }

    val effectiveCreatedAfter = createdAfter ?: OffsetDateTime.now()
    val seenIdOrder = ArrayDeque<String>()
    val seenIds = mutableSetOf<String>()

    fun remember(id: String): Boolean {
        if (!seenIds.add(id)) return false
        seenIdOrder.addLast(id)
        while (seenIdOrder.size > maxSeenDeliveryIds) {
            seenIds.remove(seenIdOrder.removeFirst())
        }
        return true
    }

    while (currentCoroutineContext().isActive) {
        var cursor: String? = null
        do {
            val response = getWebhookEvents(limit = limit, cursor = cursor)
            var pageHasRecentEvents = false
            for (event in response.data.asReversed()) {
                val matchesCreatedAfter = !event.createdAt.isBefore(effectiveCreatedAfter)
                if (matchesCreatedAfter) pageHasRecentEvents = true
                if (matchesCreatedAfter && remember(event.id)) emit(event)
            }
            val hasNext = (response.meta.paginate.hasNext ?: response.data.isNotEmpty()) && pageHasRecentEvents
            cursor = response.meta.paginate.nextPage
        } while (currentCoroutineContext().isActive && hasNext)
        delay(interval)
    }
}

inline fun <reified T : WebhookPayloadUnion> BotsService.pollWebhookPayloads(
    limit: Int? = 50,
    interval: Duration = 5.seconds,
    createdAfter: OffsetDateTime? = null,
    maxSeenDeliveryIds: Int = 5_000,
): Flow<T> = pollWebhookEvents(
    limit = limit,
    interval = interval,
    createdAfter = createdAfter,
    maxSeenDeliveryIds = maxSeenDeliveryIds,
)
    .mapNotNull { it.payload as? T }

interface ChatsService {
    suspend fun listChats(
        sort: ChatSortField? = null,
        order: SortOrder? = null,
        availability: ChatAvailability? = null,
        archived: Boolean? = null,
        lastMessageAtAfter: OffsetDateTime? = null,
        lastMessageAtBefore: OffsetDateTime? = null,
        personal: Boolean? = null,
        unread: Boolean? = null,
        limit: Int? = null,
        cursor: String? = null,
    ): ListChatsResponse {
        throw NotImplementedError("Chats.listChats is not implemented")
    }

    suspend fun listChatsAll(
        sort: ChatSortField? = null,
        order: SortOrder? = null,
        availability: ChatAvailability? = null,
        archived: Boolean? = null,
        lastMessageAtAfter: OffsetDateTime? = null,
        lastMessageAtBefore: OffsetDateTime? = null,
        personal: Boolean? = null,
        unread: Boolean? = null,
        limit: Int? = null,
    ): List<Chat> {
        throw NotImplementedError("Chats.listChatsAll is not implemented")
    }

    suspend fun getChat(id: Int): Chat {
        throw NotImplementedError("Chats.getChat is not implemented")
    }

    suspend fun downloadExport(id: Int): String {
        throw NotImplementedError("Chats.downloadExport is not implemented")
    }

    suspend fun listCompanyChats(
        activity: ChatActivity? = null,
        limit: Int? = null,
        cursor: String? = null,
    ): ListCompanyChatsResponse {
        throw NotImplementedError("Chats.listCompanyChats is not implemented")
    }

    suspend fun listCompanyChatsAll(activity: ChatActivity? = null, limit: Int? = null): List<Chat> {
        throw NotImplementedError("Chats.listCompanyChatsAll is not implemented")
    }

    suspend fun createChat(request: ChatCreateRequest): CreateChatResponse {
        throw NotImplementedError("Chats.createChat is not implemented")
    }

    suspend fun requestExport(request: ExportRequest): ChatExport {
        throw NotImplementedError("Chats.requestExport is not implemented")
    }

    suspend fun createVideoRoomLink(request: VideoRoomLinkCreateRequest): VideoRoomLink {
        throw NotImplementedError("Chats.createVideoRoomLink is not implemented")
    }

    suspend fun updateChat(id: Int, request: ChatUpdateRequest): Chat {
        throw NotImplementedError("Chats.updateChat is not implemented")
    }

    suspend fun archiveChat(id: Int) {
        throw NotImplementedError("Chats.archiveChat is not implemented")
    }

    suspend fun updateChatAvatar(id: Int, image: ByteArray): AvatarData {
        throw NotImplementedError("Chats.updateChatAvatar is not implemented")
    }

    suspend fun markChatRead(id: Int): ChatReadPosition {
        throw NotImplementedError("Chats.markChatRead is not implemented")
    }

    suspend fun unarchiveChat(id: Int) {
        throw NotImplementedError("Chats.unarchiveChat is not implemented")
    }

    suspend fun markChatUnread(id: Int, request: MarkChatUnreadRequest) {
        throw NotImplementedError("Chats.markChatUnread is not implemented")
    }

    suspend fun deleteChatAvatar(id: Int) {
        throw NotImplementedError("Chats.deleteChatAvatar is not implemented")
    }
}

class ChatsServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : ChatsService {
    override suspend fun listChats(
        sort: ChatSortField?,
        order: SortOrder?,
        availability: ChatAvailability?,
        archived: Boolean?,
        lastMessageAtAfter: OffsetDateTime?,
        lastMessageAtBefore: OffsetDateTime?,
        personal: Boolean?,
        unread: Boolean?,
        limit: Int?,
        cursor: String?,
    ): ListChatsResponse {
        val response = client.get("$baseUrl/chats") {
            sort?.let { parameter("sort", it.value) }
            order?.let { parameter("order", it.value) }
            availability?.let { parameter("availability", it.value) }
            archived?.let { parameter("archived", it) }
            lastMessageAtAfter?.let { parameter("last_message_at_after", it.toString()) }
            lastMessageAtBefore?.let { parameter("last_message_at_before", it.toString()) }
            personal?.let { parameter("personal", it) }
            unread?.let { parameter("unread", it) }
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listChatsAll(
        sort: ChatSortField?,
        order: SortOrder?,
        availability: ChatAvailability?,
        archived: Boolean?,
        lastMessageAtAfter: OffsetDateTime?,
        lastMessageAtBefore: OffsetDateTime?,
        personal: Boolean?,
        unread: Boolean?,
        limit: Int?,
    ): List<Chat> {
        val items = mutableListOf<Chat>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = listChats(
                sort = sort,
                order = order,
                availability = availability,
                archived = archived,
                lastMessageAtAfter = lastMessageAtAfter,
                lastMessageAtBefore = lastMessageAtBefore,
                personal = personal,
                unread = unread,
                limit = limit,
                cursor = cursor,
            )
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?: true
        }
        return items
    }

    override suspend fun getChat(id: Int): Chat {
        val response = client.get("$baseUrl/chats/$id")
        return when (response.status.value) {
            200 -> response.body<ChatDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun downloadExport(id: Int): String {
        val response = client.get("$baseUrl/chats/exports/$id")
        return when (response.status.value) {
            302 -> response.headers[HttpHeaders.Location]
                ?: error("Missing Location header in redirect response")
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listCompanyChats(
        activity: ChatActivity?,
        limit: Int?,
        cursor: String?,
    ): ListCompanyChatsResponse {
        val response = client.get("$baseUrl/company/chats") {
            activity?.let { parameter("activity", it.value) }
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listCompanyChatsAll(activity: ChatActivity?, limit: Int?): List<Chat> {
        val items = mutableListOf<Chat>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = listCompanyChats(activity = activity, limit = limit, cursor = cursor)
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?: true
        }
        return items
    }

    override suspend fun createChat(request: ChatCreateRequest): CreateChatResponse {
        val response = client.post("$baseUrl/chats") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            201 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun requestExport(request: ExportRequest): ChatExport {
        val response = client.post("$baseUrl/chats/exports") {
            contentType(ContentType.Application.Json)
            setBody(request)
            header("Prefer", "return=representation")
        }
        return when (response.status.value) {
            202 -> response.body<ChatExportDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun createVideoRoomLink(request: VideoRoomLinkCreateRequest): VideoRoomLink {
        val response = client.post("$baseUrl/video_room_links") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            201 -> response.body<VideoRoomLinkDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun updateChat(id: Int, request: ChatUpdateRequest): Chat {
        val response = client.put("$baseUrl/chats/$id") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            200 -> response.body<ChatDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun archiveChat(id: Int) {
        val response = client.put("$baseUrl/chats/$id/archive")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun updateChatAvatar(id: Int, image: ByteArray): AvatarData {
        val response = client.submitFormWithBinaryData(
            "$baseUrl/chats/$id/avatar",
            formData {
                append("image", image, Headers.build {
                    append(HttpHeaders.ContentDisposition, "filename=\"image\"")
                })
            },
        )
        return when (response.status.value) {
            200 -> response.body<AvatarDataDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun markChatRead(id: Int): ChatReadPosition {
        val response = client.put("$baseUrl/chats/$id/read")
        return when (response.status.value) {
            200 -> response.body<ChatReadPositionDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun unarchiveChat(id: Int) {
        val response = client.put("$baseUrl/chats/$id/unarchive")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun markChatUnread(id: Int, request: MarkChatUnreadRequest) {
        val response = client.put("$baseUrl/chats/$id/unread") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun deleteChatAvatar(id: Int) {
        val response = client.delete("$baseUrl/chats/$id/avatar")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }
}

interface MembersService {
    suspend fun listMembers(
        id: Int,
        role: ChatMemberRoleFilter? = null,
        limit: Int? = null,
        cursor: String? = null,
    ): ListMembersResponse {
        throw NotImplementedError("Members.listMembers is not implemented")
    }

    suspend fun listMembersAll(
        id: Int,
        role: ChatMemberRoleFilter? = null,
        limit: Int? = null,
    ): List<User> {
        throw NotImplementedError("Members.listMembersAll is not implemented")
    }

    suspend fun addTags(id: Int, groupTagIds: List<Int>) {
        throw NotImplementedError("Members.addTags is not implemented")
    }

    suspend fun addMembers(id: Int, request: AddMembersRequest) {
        throw NotImplementedError("Members.addMembers is not implemented")
    }

    suspend fun updateMemberRole(
        id: Int,
        userId: Int,
        role: ChatMemberRole,
    ) {
        throw NotImplementedError("Members.updateMemberRole is not implemented")
    }

    suspend fun removeTag(id: Int, tagId: Int) {
        throw NotImplementedError("Members.removeTag is not implemented")
    }

    suspend fun leaveChat(id: Int) {
        throw NotImplementedError("Members.leaveChat is not implemented")
    }

    suspend fun removeMember(id: Int, userId: Int) {
        throw NotImplementedError("Members.removeMember is not implemented")
    }
}

class MembersServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : MembersService {
    override suspend fun listMembers(
        id: Int,
        role: ChatMemberRoleFilter?,
        limit: Int?,
        cursor: String?,
    ): ListMembersResponse {
        val response = client.get("$baseUrl/chats/$id/members") {
            role?.let { parameter("role", it.value) }
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listMembersAll(
        id: Int,
        role: ChatMemberRoleFilter?,
        limit: Int?,
    ): List<User> {
        val items = mutableListOf<User>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = listMembers(
                id = id,
                role = role,
                limit = limit,
                cursor = cursor,
            )
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?: true
        }
        return items
    }

    override suspend fun addTags(id: Int, groupTagIds: List<Int>) {
        val response = client.post("$baseUrl/chats/$id/group_tags") {
            contentType(ContentType.Application.Json)
            setBody(AddTagsRequest(groupTagIds = groupTagIds))
        }
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun addMembers(id: Int, request: AddMembersRequest) {
        val response = client.post("$baseUrl/chats/$id/members") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun updateMemberRole(
        id: Int,
        userId: Int,
        role: ChatMemberRole,
    ) {
        val response = client.put("$baseUrl/chats/$id/members/$userId") {
            contentType(ContentType.Application.Json)
            setBody(UpdateMemberRoleRequest(role = role))
        }
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun removeTag(id: Int, tagId: Int) {
        val response = client.delete("$baseUrl/chats/$id/group_tags/$tagId")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun leaveChat(id: Int) {
        val response = client.delete("$baseUrl/chats/$id/leave")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun removeMember(id: Int, userId: Int) {
        val response = client.delete("$baseUrl/chats/$id/members/$userId")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }
}

interface MessagesService {
    suspend fun listPinnedMessages(
        id: Int,
        limit: Int? = null,
        cursor: String? = null,
    ): ListPinnedMessagesResponse {
        throw NotImplementedError("Messages.listPinnedMessages is not implemented")
    }

    suspend fun listPinnedMessagesAll(id: Int, limit: Int? = null): List<Message> {
        throw NotImplementedError("Messages.listPinnedMessagesAll is not implemented")
    }

    suspend fun getMessageHistory(id: Int): GetMessageHistoryResponse {
        throw NotImplementedError("Messages.getMessageHistory is not implemented")
    }

    suspend fun listChatMessages(
        chatId: Int,
        sort: MessageSortField? = null,
        order: SortOrder? = null,
        limit: Int? = null,
        cursor: String? = null,
        afterMessageId: Int? = null,
    ): ListChatMessagesResponse {
        throw NotImplementedError("Messages.listChatMessages is not implemented")
    }

    suspend fun listChatMessagesAll(
        chatId: Int,
        sort: MessageSortField? = null,
        order: SortOrder? = null,
        limit: Int? = null,
        afterMessageId: Int? = null,
    ): List<Message> {
        throw NotImplementedError("Messages.listChatMessagesAll is not implemented")
    }

    suspend fun getMessage(id: Int): Message {
        throw NotImplementedError("Messages.getMessage is not implemented")
    }

    suspend fun createMessage(request: MessageCreateRequest): Message {
        throw NotImplementedError("Messages.createMessage is not implemented")
    }

    suspend fun unfurl(id: Int, request: LinkPreviewsRequest) {
        throw NotImplementedError("Messages.unfurl is not implemented")
    }

    suspend fun pinMessage(id: Int) {
        throw NotImplementedError("Messages.pinMessage is not implemented")
    }

    suspend fun updateMessage(id: Int, request: MessageUpdateRequest): Message {
        throw NotImplementedError("Messages.updateMessage is not implemented")
    }

    suspend fun deleteMessage(id: Int) {
        throw NotImplementedError("Messages.deleteMessage is not implemented")
    }

    suspend fun unpinMessage(id: Int) {
        throw NotImplementedError("Messages.unpinMessage is not implemented")
    }
}

class MessagesServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : MessagesService {
    override suspend fun listPinnedMessages(
        id: Int,
        limit: Int?,
        cursor: String?,
    ): ListPinnedMessagesResponse {
        val response = client.get("$baseUrl/chats/$id/pinned_messages") {
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listPinnedMessagesAll(id: Int, limit: Int?): List<Message> {
        val items = mutableListOf<Message>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = listPinnedMessages(id = id, limit = limit, cursor = cursor)
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?: true
        }
        return items
    }

    override suspend fun getMessageHistory(id: Int): GetMessageHistoryResponse {
        val response = client.get("$baseUrl/company/messages/$id/history")
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listChatMessages(
        chatId: Int,
        sort: MessageSortField?,
        order: SortOrder?,
        limit: Int?,
        cursor: String?,
        afterMessageId: Int?,
    ): ListChatMessagesResponse {
        val response = client.get("$baseUrl/messages") {
            parameter("chat_id", chatId)
            sort?.let { parameter("sort", it.value) }
            order?.let { parameter("order", it.value) }
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
            afterMessageId?.let { parameter("after_message_id", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listChatMessagesAll(
        chatId: Int,
        sort: MessageSortField?,
        order: SortOrder?,
        limit: Int?,
        afterMessageId: Int?,
    ): List<Message> {
        val items = mutableListOf<Message>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = listChatMessages(
                chatId = chatId,
                sort = sort,
                order = order,
                limit = limit,
                cursor = cursor,
                afterMessageId = afterMessageId,
            )
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?: true
        }
        return items
    }

    override suspend fun getMessage(id: Int): Message {
        val response = client.get("$baseUrl/messages/$id")
        return when (response.status.value) {
            200 -> response.body<MessageDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun createMessage(request: MessageCreateRequest): Message {
        val response = client.post("$baseUrl/messages") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            201 -> response.body<MessageDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun unfurl(id: Int, request: LinkPreviewsRequest) {
        val response = client.post("$baseUrl/messages/$id/link_previews") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun pinMessage(id: Int) {
        val response = client.post("$baseUrl/messages/$id/pin")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun updateMessage(id: Int, request: MessageUpdateRequest): Message {
        val response = client.put("$baseUrl/messages/$id") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            200 -> response.body<MessageDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun deleteMessage(id: Int) {
        val response = client.delete("$baseUrl/messages/$id")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun unpinMessage(id: Int) {
        val response = client.delete("$baseUrl/messages/$id/pin")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }
}

interface CompanyService {
    suspend fun getCompany(): Company {
        throw NotImplementedError("Company.getCompany is not implemented")
    }

    suspend fun getInviteLink(): InviteLink {
        throw NotImplementedError("Company.getInviteLink is not implemented")
    }

    suspend fun reissueInviteLink(): InviteLink {
        throw NotImplementedError("Company.reissueInviteLink is not implemented")
    }

    suspend fun updateCompany(request: CompanyUpdateRequest): Company {
        throw NotImplementedError("Company.updateCompany is not implemented")
    }
}

class CompanyServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : CompanyService {
    override suspend fun getCompany(): Company {
        val response = client.get("$baseUrl/company")
        return when (response.status.value) {
            200 -> response.body<CompanyDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun getInviteLink(): InviteLink {
        val response = client.get("$baseUrl/company/invite_link")
        return when (response.status.value) {
            200 -> response.body<InviteLinkDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun reissueInviteLink(): InviteLink {
        val response = client.post("$baseUrl/company/invite_link")
        return when (response.status.value) {
            200 -> response.body<InviteLinkDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun updateCompany(request: CompanyUpdateRequest): Company {
        val response = client.put("$baseUrl/company") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            200 -> response.body<CompanyDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }
}

interface CustomPropertiesService {
    suspend fun listProperties(entityType: SearchEntityType): ListPropertiesResponse {
        throw NotImplementedError("Custom Properties.listProperties is not implemented")
    }
}

class CustomPropertiesServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : CustomPropertiesService {
    override suspend fun listProperties(entityType: SearchEntityType): ListPropertiesResponse {
        val response = client.get("$baseUrl/custom_properties") {
            parameter("entity_type", entityType.value)
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }
}

interface FilesService {
    suspend fun downloadFile(id: Int, target: FileTarget? = null): ByteArray {
        throw NotImplementedError("Files.downloadFile is not implemented")
    }

    suspend fun uploadFile(directUrl: String, request: FileUploadRequest) {
        throw NotImplementedError("Files.uploadFile is not implemented")
    }

    suspend fun getUploadParams(): UploadParams {
        throw NotImplementedError("Files.getUploadParams is not implemented")
    }
}

class FilesServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : FilesService {
    override suspend fun downloadFile(id: Int, target: FileTarget?): ByteArray {
        val response = client.get("$baseUrl/files/$id") {
            target?.let { parameter("target", it.value) }
        }
        return when (response.status.value) {
            200 -> response.body<ByteArray>()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun uploadFile(directUrl: String, request: FileUploadRequest) {
        val response = client.submitFormWithBinaryData(
            directUrl,
            formData {
                request.acl?.let { append("acl", it) }
                request.bucket?.let { append("bucket", it) }
                append("Content-Disposition", request.contentDisposition)
                append("policy", request.policy)
                append("x-amz-credential", request.xAmzCredential)
                append("x-amz-algorithm", request.xAmzAlgorithm)
                append("x-amz-date", request.xAmzDate)
                append("x-amz-signature", request.xAmzSignature)
                append("key", request.key)
                append("file", request.file, Headers.build {
                    append(HttpHeaders.ContentDisposition, "filename=\"file\"")
                })
            },
        ) {
            attributes.put(PachcaNoAuth, Unit)
        }
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun getUploadParams(): UploadParams {
        val response = client.post("$baseUrl/uploads")
        return when (response.status.value) {
            201 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }
}

interface DraftsService {
    suspend fun listDrafts(
        type: DraftType? = null,
        entityType: MessageEntityType? = null,
        entityId: Int? = null,
        limit: Int? = null,
        cursor: String? = null,
    ): ListDraftsResponse {
        throw NotImplementedError("Drafts.listDrafts is not implemented")
    }

    suspend fun listDraftsAll(
        type: DraftType? = null,
        entityType: MessageEntityType? = null,
        entityId: Int? = null,
        limit: Int? = null,
    ): List<Draft> {
        throw NotImplementedError("Drafts.listDraftsAll is not implemented")
    }

    suspend fun getDraft(id: Int): Draft {
        throw NotImplementedError("Drafts.getDraft is not implemented")
    }

    suspend fun createDraft(request: DraftCreateRequest): Draft {
        throw NotImplementedError("Drafts.createDraft is not implemented")
    }

    suspend fun updateDraft(id: Int, request: DraftUpdateRequest): Draft {
        throw NotImplementedError("Drafts.updateDraft is not implemented")
    }

    suspend fun deleteDraft(id: Int) {
        throw NotImplementedError("Drafts.deleteDraft is not implemented")
    }
}

class DraftsServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : DraftsService {
    override suspend fun listDrafts(
        type: DraftType?,
        entityType: MessageEntityType?,
        entityId: Int?,
        limit: Int?,
        cursor: String?,
    ): ListDraftsResponse {
        val response = client.get("$baseUrl/drafts") {
            type?.let { parameter("type", it.value) }
            entityType?.let { parameter("entity_type", it.value) }
            entityId?.let { parameter("entity_id", it) }
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listDraftsAll(
        type: DraftType?,
        entityType: MessageEntityType?,
        entityId: Int?,
        limit: Int?,
    ): List<Draft> {
        val items = mutableListOf<Draft>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = listDrafts(
                type = type,
                entityType = entityType,
                entityId = entityId,
                limit = limit,
                cursor = cursor,
            )
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?: true
        }
        return items
    }

    override suspend fun getDraft(id: Int): Draft {
        val response = client.get("$baseUrl/drafts/$id")
        return when (response.status.value) {
            200 -> response.body<DraftDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun createDraft(request: DraftCreateRequest): Draft {
        val response = client.post("$baseUrl/drafts") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            201 -> response.body<DraftDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun updateDraft(id: Int, request: DraftUpdateRequest): Draft {
        val response = client.put("$baseUrl/drafts/$id") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            200 -> response.body<DraftDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun deleteDraft(id: Int) {
        val response = client.delete("$baseUrl/drafts/$id")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }
}

interface GroupTagsService {
    suspend fun listTags(
        names: List<String>? = null,
        limit: Int? = null,
        cursor: String? = null,
    ): ListTagsResponse {
        throw NotImplementedError("Group tags.listTags is not implemented")
    }

    suspend fun listTagsAll(names: List<String>? = null, limit: Int? = null): List<GroupTag> {
        throw NotImplementedError("Group tags.listTagsAll is not implemented")
    }

    suspend fun getTag(id: Int): GroupTag {
        throw NotImplementedError("Group tags.getTag is not implemented")
    }

    suspend fun getTagUsers(
        id: Int,
        limit: Int? = null,
        cursor: String? = null,
    ): GetTagUsersResponse {
        throw NotImplementedError("Group tags.getTagUsers is not implemented")
    }

    suspend fun getTagUsersAll(id: Int, limit: Int? = null): List<User> {
        throw NotImplementedError("Group tags.getTagUsersAll is not implemented")
    }

    suspend fun createTag(request: GroupTagRequest): GroupTag {
        throw NotImplementedError("Group tags.createTag is not implemented")
    }

    suspend fun updateTag(id: Int, request: GroupTagRequest): GroupTag {
        throw NotImplementedError("Group tags.updateTag is not implemented")
    }

    suspend fun deleteTag(id: Int) {
        throw NotImplementedError("Group tags.deleteTag is not implemented")
    }
}

class GroupTagsServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : GroupTagsService {
    override suspend fun listTags(
        names: List<String>?,
        limit: Int?,
        cursor: String?,
    ): ListTagsResponse {
        val response = client.get("$baseUrl/group_tags") {
            names?.forEach { parameter("names[]", it) }
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listTagsAll(names: List<String>?, limit: Int?): List<GroupTag> {
        val items = mutableListOf<GroupTag>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = listTags(names = names, limit = limit, cursor = cursor)
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?: true
        }
        return items
    }

    override suspend fun getTag(id: Int): GroupTag {
        val response = client.get("$baseUrl/group_tags/$id")
        return when (response.status.value) {
            200 -> response.body<GroupTagDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun getTagUsers(
        id: Int,
        limit: Int?,
        cursor: String?,
    ): GetTagUsersResponse {
        val response = client.get("$baseUrl/group_tags/$id/users") {
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun getTagUsersAll(id: Int, limit: Int?): List<User> {
        val items = mutableListOf<User>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = getTagUsers(id = id, limit = limit, cursor = cursor)
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?: true
        }
        return items
    }

    override suspend fun createTag(request: GroupTagRequest): GroupTag {
        val response = client.post("$baseUrl/group_tags") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            201 -> response.body<GroupTagDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun updateTag(id: Int, request: GroupTagRequest): GroupTag {
        val response = client.put("$baseUrl/group_tags/$id") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            200 -> response.body<GroupTagDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun deleteTag(id: Int) {
        val response = client.delete("$baseUrl/group_tags/$id")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }
}

interface ImportantMessagesService {
    suspend fun listImportantMessages(limit: Int? = null, cursor: String? = null): ListImportantMessagesResponse {
        throw NotImplementedError("Important messages.listImportantMessages is not implemented")
    }

    suspend fun listImportantMessagesAll(limit: Int? = null): List<Message> {
        throw NotImplementedError("Important messages.listImportantMessagesAll is not implemented")
    }

    suspend fun addMessageToImportant(messageId: Int) {
        throw NotImplementedError("Important messages.addMessageToImportant is not implemented")
    }

    suspend fun removeMessageFromImportant(id: Int) {
        throw NotImplementedError("Important messages.removeMessageFromImportant is not implemented")
    }
}

class ImportantMessagesServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : ImportantMessagesService {
    override suspend fun listImportantMessages(limit: Int?, cursor: String?): ListImportantMessagesResponse {
        val response = client.get("$baseUrl/important_messages") {
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listImportantMessagesAll(limit: Int?): List<Message> {
        val items = mutableListOf<Message>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = listImportantMessages(limit = limit, cursor = cursor)
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?: true
        }
        return items
    }

    override suspend fun addMessageToImportant(messageId: Int) {
        val response = client.post("$baseUrl/important_messages") {
            contentType(ContentType.Application.Json)
            setBody(ImportantMessageRequest(messageId = messageId))
        }
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun removeMessageFromImportant(id: Int) {
        val response = client.delete("$baseUrl/important_messages/$id")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }
}

interface ReactionsService {
    suspend fun listReactions(
        id: Int,
        limit: Int? = null,
        cursor: String? = null,
    ): ListReactionsResponse {
        throw NotImplementedError("Reactions.listReactions is not implemented")
    }

    suspend fun listReactionsAll(id: Int, limit: Int? = null): List<Reaction> {
        throw NotImplementedError("Reactions.listReactionsAll is not implemented")
    }

    suspend fun addReaction(id: Int, request: ReactionRequest): Reaction {
        throw NotImplementedError("Reactions.addReaction is not implemented")
    }

    suspend fun removeReaction(
        id: Int,
        code: String? = null,
        name: String? = null,
    ) {
        throw NotImplementedError("Reactions.removeReaction is not implemented")
    }
}

class ReactionsServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : ReactionsService {
    override suspend fun listReactions(
        id: Int,
        limit: Int?,
        cursor: String?,
    ): ListReactionsResponse {
        val response = client.get("$baseUrl/messages/$id/reactions") {
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listReactionsAll(id: Int, limit: Int?): List<Reaction> {
        val items = mutableListOf<Reaction>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = listReactions(id = id, limit = limit, cursor = cursor)
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?: true
        }
        return items
    }

    override suspend fun addReaction(id: Int, request: ReactionRequest): Reaction {
        val response = client.post("$baseUrl/messages/$id/reactions") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            201 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun removeReaction(
        id: Int,
        code: String?,
        name: String?,
    ) {
        val response = client.delete("$baseUrl/messages/$id/reactions") {
            code?.let { parameter("code", it) }
            name?.let { parameter("name", it) }
        }
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }
}

interface ReadMembersService {
    suspend fun listReadMembers(
        id: Int,
        limit: Int? = null,
        cursor: String? = null,
    ): ListReadMembersResponse {
        throw NotImplementedError("Read members.listReadMembers is not implemented")
    }

    suspend fun listReadMembersAll(id: Int, limit: Int? = null): List<Int> {
        throw NotImplementedError("Read members.listReadMembersAll is not implemented")
    }
}

class ReadMembersServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : ReadMembersService {
    override suspend fun listReadMembers(
        id: Int,
        limit: Int?,
        cursor: String?,
    ): ListReadMembersResponse {
        val response = client.get("$baseUrl/messages/$id/read_member_ids") {
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listReadMembersAll(id: Int, limit: Int?): List<Int> {
        val items = mutableListOf<Int>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = listReadMembers(id = id, limit = limit, cursor = cursor)
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?: true
        }
        return items
    }
}

interface ThreadsService {
    suspend fun listThreads(
        lastMessageAtAfter: OffsetDateTime? = null,
        lastMessageAtBefore: OffsetDateTime? = null,
        unread: Boolean? = null,
        limit: Int? = null,
        cursor: String? = null,
    ): ListThreadsResponse {
        throw NotImplementedError("Threads.listThreads is not implemented")
    }

    suspend fun listThreadsAll(
        lastMessageAtAfter: OffsetDateTime? = null,
        lastMessageAtBefore: OffsetDateTime? = null,
        unread: Boolean? = null,
        limit: Int? = null,
    ): List<Thread> {
        throw NotImplementedError("Threads.listThreadsAll is not implemented")
    }

    suspend fun getThread(id: Int): Thread {
        throw NotImplementedError("Threads.getThread is not implemented")
    }

    suspend fun createThread(id: Int): Thread {
        throw NotImplementedError("Threads.createThread is not implemented")
    }

    suspend fun createStandaloneThread(): Thread {
        throw NotImplementedError("Threads.createStandaloneThread is not implemented")
    }
}

class ThreadsServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : ThreadsService {
    override suspend fun listThreads(
        lastMessageAtAfter: OffsetDateTime?,
        lastMessageAtBefore: OffsetDateTime?,
        unread: Boolean?,
        limit: Int?,
        cursor: String?,
    ): ListThreadsResponse {
        val response = client.get("$baseUrl/threads") {
            lastMessageAtAfter?.let { parameter("last_message_at_after", it.toString()) }
            lastMessageAtBefore?.let { parameter("last_message_at_before", it.toString()) }
            unread?.let { parameter("unread", it) }
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listThreadsAll(
        lastMessageAtAfter: OffsetDateTime?,
        lastMessageAtBefore: OffsetDateTime?,
        unread: Boolean?,
        limit: Int?,
    ): List<Thread> {
        val items = mutableListOf<Thread>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = listThreads(
                lastMessageAtAfter = lastMessageAtAfter,
                lastMessageAtBefore = lastMessageAtBefore,
                unread = unread,
                limit = limit,
                cursor = cursor,
            )
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?: true
        }
        return items
    }

    override suspend fun getThread(id: Int): Thread {
        val response = client.get("$baseUrl/threads/$id")
        return when (response.status.value) {
            200 -> response.body<ThreadDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun createThread(id: Int): Thread {
        val response = client.post("$baseUrl/messages/$id/thread")
        return when (response.status.value) {
            201 -> response.body<ThreadDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun createStandaloneThread(): Thread {
        val response = client.post("$baseUrl/threads")
        return when (response.status.value) {
            201 -> response.body<ThreadDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }
}

interface OAuthService {
    suspend fun getTokenInfo(): AccessTokenInfo {
        throw NotImplementedError("OAuth.getTokenInfo is not implemented")
    }

    suspend fun revokeToken(request: OAuthRevokeRequest) {
        throw NotImplementedError("OAuth.revokeToken is not implemented")
    }

    suspend fun exchangeToken(request: OAuthTokenRequest): OAuthToken {
        throw NotImplementedError("OAuth.exchangeToken is not implemented")
    }
}

class OAuthServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : OAuthService {
    override suspend fun getTokenInfo(): AccessTokenInfo {
        val response = client.get("$baseUrl/oauth/token/info")
        return when (response.status.value) {
            200 -> response.body<AccessTokenInfoDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun revokeToken(request: OAuthRevokeRequest) {
        val response = client.post("$baseUrl/oauth/revoke") {
            setBody(FormDataContent(formParameters(pachcaJson.encodeToJsonElement(OAuthRevokeRequest.serializer(), request))))
        }
        when (response.status.value) {
            200 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun exchangeToken(request: OAuthTokenRequest): OAuthToken {
        val response = client.post("$baseUrl/oauth/token") {
            setBody(FormDataContent(formParameters(pachcaJson.encodeToJsonElement(OAuthTokenRequest.serializer(), request))))
            attributes.put(PachcaNoAuth, Unit)
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }
}

interface ProfileService {
    suspend fun getProfile(): User {
        throw NotImplementedError("Profile.getProfile is not implemented")
    }

    suspend fun getStatus(): UserStatus {
        throw NotImplementedError("Profile.getStatus is not implemented")
    }

    suspend fun updateProfile(request: ProfileUpdateRequest): User {
        throw NotImplementedError("Profile.updateProfile is not implemented")
    }

    suspend fun updateProfileAvatar(image: ByteArray): AvatarData {
        throw NotImplementedError("Profile.updateProfileAvatar is not implemented")
    }

    suspend fun updateStatus(request: StatusUpdateRequest): UserStatus {
        throw NotImplementedError("Profile.updateStatus is not implemented")
    }

    suspend fun deleteProfileAvatar() {
        throw NotImplementedError("Profile.deleteProfileAvatar is not implemented")
    }

    suspend fun deleteStatus() {
        throw NotImplementedError("Profile.deleteStatus is not implemented")
    }

    suspend fun getTokenInfo(): AccessTokenInfo {
        throw NotImplementedError("Profile.getTokenInfo is not implemented")
    }
}

class ProfileServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : ProfileService {
    override suspend fun getProfile(): User {
        val response = client.get("$baseUrl/profile")
        return when (response.status.value) {
            200 -> response.body<UserDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun getStatus(): UserStatus {
        val response = client.get("$baseUrl/profile/status")
        return when (response.status.value) {
            200 -> response.body<UserStatusDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun updateProfile(request: ProfileUpdateRequest): User {
        val response = client.put("$baseUrl/profile") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            200 -> response.body<UserDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun updateProfileAvatar(image: ByteArray): AvatarData {
        val response = client.submitFormWithBinaryData(
            "$baseUrl/profile/avatar",
            formData {
                append("image", image, Headers.build {
                    append(HttpHeaders.ContentDisposition, "filename=\"image\"")
                })
            },
        )
        return when (response.status.value) {
            200 -> response.body<AvatarDataDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun updateStatus(request: StatusUpdateRequest): UserStatus {
        val response = client.put("$baseUrl/profile/status") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            200 -> response.body<UserStatusDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun deleteProfileAvatar() {
        val response = client.delete("$baseUrl/profile/avatar")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun deleteStatus() {
        val response = client.delete("$baseUrl/profile/status")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun getTokenInfo(): AccessTokenInfo {
        val response = client.get("$baseUrl/oauth/token/info")
        return when (response.status.value) {
            200 -> response.body<AccessTokenInfoDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }
}

interface SearchService {
    suspend fun searchChats(
        query: String? = null,
        limit: Int? = null,
        cursor: String? = null,
        order: SortOrder? = null,
        createdFrom: OffsetDateTime? = null,
        createdTo: OffsetDateTime? = null,
        active: Boolean? = null,
        chatSubtype: ChatSubtype? = null,
        personal: Boolean? = null,
    ): SearchChatsResponse {
        throw NotImplementedError("Search.searchChats is not implemented")
    }

    suspend fun searchChatsAll(
        query: String? = null,
        limit: Int? = null,
        order: SortOrder? = null,
        createdFrom: OffsetDateTime? = null,
        createdTo: OffsetDateTime? = null,
        active: Boolean? = null,
        chatSubtype: ChatSubtype? = null,
        personal: Boolean? = null,
    ): List<Chat> {
        throw NotImplementedError("Search.searchChatsAll is not implemented")
    }

    suspend fun searchMessages(
        query: String? = null,
        limit: Int? = null,
        cursor: String? = null,
        order: SortOrder? = null,
        sort: MessageSearchSort? = null,
        createdFrom: OffsetDateTime? = null,
        createdTo: OffsetDateTime? = null,
        chatIds: List<Int>? = null,
        userIds: List<Int>? = null,
        active: Boolean? = null,
    ): SearchMessagesResponse {
        throw NotImplementedError("Search.searchMessages is not implemented")
    }

    suspend fun searchMessagesAll(
        query: String? = null,
        limit: Int? = null,
        order: SortOrder? = null,
        sort: MessageSearchSort? = null,
        createdFrom: OffsetDateTime? = null,
        createdTo: OffsetDateTime? = null,
        chatIds: List<Int>? = null,
        userIds: List<Int>? = null,
        active: Boolean? = null,
    ): List<Message> {
        throw NotImplementedError("Search.searchMessagesAll is not implemented")
    }

    suspend fun searchUsers(
        query: String? = null,
        limit: Int? = null,
        cursor: String? = null,
        sort: SearchSortOrder? = null,
        order: SortOrder? = null,
        createdFrom: OffsetDateTime? = null,
        createdTo: OffsetDateTime? = null,
        companyRoles: List<UserRole>? = null,
    ): SearchUsersResponse {
        throw NotImplementedError("Search.searchUsers is not implemented")
    }

    suspend fun searchUsersAll(
        query: String? = null,
        limit: Int? = null,
        sort: SearchSortOrder? = null,
        order: SortOrder? = null,
        createdFrom: OffsetDateTime? = null,
        createdTo: OffsetDateTime? = null,
        companyRoles: List<UserRole>? = null,
    ): List<User> {
        throw NotImplementedError("Search.searchUsersAll is not implemented")
    }
}

class SearchServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : SearchService {
    override suspend fun searchChats(
        query: String?,
        limit: Int?,
        cursor: String?,
        order: SortOrder?,
        createdFrom: OffsetDateTime?,
        createdTo: OffsetDateTime?,
        active: Boolean?,
        chatSubtype: ChatSubtype?,
        personal: Boolean?,
    ): SearchChatsResponse {
        val response = client.get("$baseUrl/search/chats") {
            query?.let { parameter("query", it) }
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
            order?.let { parameter("order", it.value) }
            createdFrom?.let { parameter("created_from", it.toString()) }
            createdTo?.let { parameter("created_to", it.toString()) }
            active?.let { parameter("active", it) }
            chatSubtype?.let { parameter("chat_subtype", it.value) }
            personal?.let { parameter("personal", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun searchChatsAll(
        query: String?,
        limit: Int?,
        order: SortOrder?,
        createdFrom: OffsetDateTime?,
        createdTo: OffsetDateTime?,
        active: Boolean?,
        chatSubtype: ChatSubtype?,
        personal: Boolean?,
    ): List<Chat> {
        val items = mutableListOf<Chat>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = searchChats(
                query = query,
                limit = limit,
                cursor = cursor,
                order = order,
                createdFrom = createdFrom,
                createdTo = createdTo,
                active = active,
                chatSubtype = chatSubtype,
                personal = personal,
            )
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext
        }
        return items
    }

    override suspend fun searchMessages(
        query: String?,
        limit: Int?,
        cursor: String?,
        order: SortOrder?,
        sort: MessageSearchSort?,
        createdFrom: OffsetDateTime?,
        createdTo: OffsetDateTime?,
        chatIds: List<Int>?,
        userIds: List<Int>?,
        active: Boolean?,
    ): SearchMessagesResponse {
        val response = client.get("$baseUrl/search/messages") {
            query?.let { parameter("query", it) }
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
            order?.let { parameter("order", it.value) }
            sort?.let { parameter("sort", it.value) }
            createdFrom?.let { parameter("created_from", it.toString()) }
            createdTo?.let { parameter("created_to", it.toString()) }
            chatIds?.forEach { parameter("chat_ids[]", it) }
            userIds?.forEach { parameter("user_ids[]", it) }
            active?.let { parameter("active", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun searchMessagesAll(
        query: String?,
        limit: Int?,
        order: SortOrder?,
        sort: MessageSearchSort?,
        createdFrom: OffsetDateTime?,
        createdTo: OffsetDateTime?,
        chatIds: List<Int>?,
        userIds: List<Int>?,
        active: Boolean?,
    ): List<Message> {
        val items = mutableListOf<Message>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = searchMessages(
                query = query,
                limit = limit,
                cursor = cursor,
                order = order,
                sort = sort,
                createdFrom = createdFrom,
                createdTo = createdTo,
                chatIds = chatIds,
                userIds = userIds,
                active = active,
            )
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext
        }
        return items
    }

    override suspend fun searchUsers(
        query: String?,
        limit: Int?,
        cursor: String?,
        sort: SearchSortOrder?,
        order: SortOrder?,
        createdFrom: OffsetDateTime?,
        createdTo: OffsetDateTime?,
        companyRoles: List<UserRole>?,
    ): SearchUsersResponse {
        val response = client.get("$baseUrl/search/users") {
            query?.let { parameter("query", it) }
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
            sort?.let { parameter("sort", it.value) }
            order?.let { parameter("order", it.value) }
            createdFrom?.let { parameter("created_from", it.toString()) }
            createdTo?.let { parameter("created_to", it.toString()) }
            companyRoles?.forEach { parameter("company_roles[]", it.value) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun searchUsersAll(
        query: String?,
        limit: Int?,
        sort: SearchSortOrder?,
        order: SortOrder?,
        createdFrom: OffsetDateTime?,
        createdTo: OffsetDateTime?,
        companyRoles: List<UserRole>?,
    ): List<User> {
        val items = mutableListOf<User>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = searchUsers(
                query = query,
                limit = limit,
                cursor = cursor,
                sort = sort,
                order = order,
                createdFrom = createdFrom,
                createdTo = createdTo,
                companyRoles = companyRoles,
            )
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext
        }
        return items
    }
}

interface TasksService {
    suspend fun listTasks(
        status: TaskStatus? = null,
        chatIds: List<Int>? = null,
        performerIds: List<Int>? = null,
        authorId: Int? = null,
        limit: Int? = null,
        cursor: String? = null,
    ): ListTasksResponse {
        throw NotImplementedError("Tasks.listTasks is not implemented")
    }

    suspend fun listTasksAll(
        status: TaskStatus? = null,
        chatIds: List<Int>? = null,
        performerIds: List<Int>? = null,
        authorId: Int? = null,
        limit: Int? = null,
    ): List<Task> {
        throw NotImplementedError("Tasks.listTasksAll is not implemented")
    }

    suspend fun getTask(id: Int): Task {
        throw NotImplementedError("Tasks.getTask is not implemented")
    }

    suspend fun createTask(request: TaskCreateRequest): Task {
        throw NotImplementedError("Tasks.createTask is not implemented")
    }

    suspend fun updateTask(id: Int, request: TaskUpdateRequest): Task {
        throw NotImplementedError("Tasks.updateTask is not implemented")
    }

    suspend fun deleteTask(id: Int) {
        throw NotImplementedError("Tasks.deleteTask is not implemented")
    }
}

class TasksServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : TasksService {
    override suspend fun listTasks(
        status: TaskStatus?,
        chatIds: List<Int>?,
        performerIds: List<Int>?,
        authorId: Int?,
        limit: Int?,
        cursor: String?,
    ): ListTasksResponse {
        val response = client.get("$baseUrl/tasks") {
            status?.let { parameter("status", it.value) }
            chatIds?.forEach { parameter("chat_ids[]", it) }
            performerIds?.forEach { parameter("performer_ids[]", it) }
            authorId?.let { parameter("author_id", it) }
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listTasksAll(
        status: TaskStatus?,
        chatIds: List<Int>?,
        performerIds: List<Int>?,
        authorId: Int?,
        limit: Int?,
    ): List<Task> {
        val items = mutableListOf<Task>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = listTasks(
                status = status,
                chatIds = chatIds,
                performerIds = performerIds,
                authorId = authorId,
                limit = limit,
                cursor = cursor,
            )
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?: true
        }
        return items
    }

    override suspend fun getTask(id: Int): Task {
        val response = client.get("$baseUrl/tasks/$id")
        return when (response.status.value) {
            200 -> response.body<TaskDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun createTask(request: TaskCreateRequest): Task {
        val response = client.post("$baseUrl/tasks") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            201 -> response.body<TaskDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun updateTask(id: Int, request: TaskUpdateRequest): Task {
        val response = client.put("$baseUrl/tasks/$id") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            200 -> response.body<TaskDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun deleteTask(id: Int) {
        val response = client.delete("$baseUrl/tasks/$id")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }
}

interface UsersService {
    suspend fun listUsers(
        query: String? = null,
        limit: Int? = null,
        cursor: String? = null,
    ): ListUsersResponse {
        throw NotImplementedError("Users.listUsers is not implemented")
    }

    suspend fun listUsersAll(query: String? = null, limit: Int? = null): List<User> {
        throw NotImplementedError("Users.listUsersAll is not implemented")
    }

    suspend fun getUser(id: Int): User {
        throw NotImplementedError("Users.getUser is not implemented")
    }

    suspend fun getUserStatus(userId: Int): UserStatus {
        throw NotImplementedError("Users.getUserStatus is not implemented")
    }

    suspend fun createUser(request: UserCreateRequest): User {
        throw NotImplementedError("Users.createUser is not implemented")
    }

    suspend fun updateUser(id: Int, request: UserUpdateRequest): User {
        throw NotImplementedError("Users.updateUser is not implemented")
    }

    suspend fun updateUserAvatar(userId: Int, image: ByteArray): AvatarData {
        throw NotImplementedError("Users.updateUserAvatar is not implemented")
    }

    suspend fun updateUserStatus(userId: Int, request: StatusUpdateRequest): UserStatus {
        throw NotImplementedError("Users.updateUserStatus is not implemented")
    }

    suspend fun deleteUser(id: Int) {
        throw NotImplementedError("Users.deleteUser is not implemented")
    }

    suspend fun deleteUserAvatar(userId: Int) {
        throw NotImplementedError("Users.deleteUserAvatar is not implemented")
    }

    suspend fun deleteUserStatus(userId: Int) {
        throw NotImplementedError("Users.deleteUserStatus is not implemented")
    }
}

class UsersServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : UsersService {
    override suspend fun listUsers(
        query: String?,
        limit: Int?,
        cursor: String?,
    ): ListUsersResponse {
        val response = client.get("$baseUrl/users") {
            query?.let { parameter("query", it) }
            limit?.let { parameter("limit", it) }
            cursor?.let { parameter("cursor", it) }
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listUsersAll(query: String?, limit: Int?): List<User> {
        val items = mutableListOf<User>()
        var cursor: String? = null
        var hasNext = true
        while (hasNext) {
            val response = listUsers(query = query, limit = limit, cursor = cursor)
            items.addAll(response.data)
            if (response.data.isEmpty()) break
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?: true
        }
        return items
    }

    override suspend fun getUser(id: Int): User {
        val response = client.get("$baseUrl/users/$id")
        return when (response.status.value) {
            200 -> response.body<UserDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun getUserStatus(userId: Int): UserStatus {
        val response = client.get("$baseUrl/users/$userId/status")
        return when (response.status.value) {
            200 -> response.body<UserStatusDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun createUser(request: UserCreateRequest): User {
        val response = client.post("$baseUrl/users") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            201 -> response.body<UserDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun updateUser(id: Int, request: UserUpdateRequest): User {
        val response = client.put("$baseUrl/users/$id") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            200 -> response.body<UserDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun updateUserAvatar(userId: Int, image: ByteArray): AvatarData {
        val response = client.submitFormWithBinaryData(
            "$baseUrl/users/$userId/avatar",
            formData {
                append("image", image, Headers.build {
                    append(HttpHeaders.ContentDisposition, "filename=\"image\"")
                })
            },
        )
        return when (response.status.value) {
            200 -> response.body<AvatarDataDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun updateUserStatus(userId: Int, request: StatusUpdateRequest): UserStatus {
        val response = client.put("$baseUrl/users/$userId/status") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            200 -> response.body<UserStatusDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun deleteUser(id: Int) {
        val response = client.delete("$baseUrl/users/$id")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun deleteUserAvatar(userId: Int) {
        val response = client.delete("$baseUrl/users/$userId/avatar")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun deleteUserStatus(userId: Int) {
        val response = client.delete("$baseUrl/users/$userId/status")
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }
}

interface ViewsService {
    suspend fun submitViewResponse(viewId: String, request: SubmitViewResponseRequest): SubmitViewResponseResult {
        throw NotImplementedError("Views.submitViewResponse is not implemented")
    }

    suspend fun openView(request: OpenViewRequest): OpenViewResult {
        throw NotImplementedError("Views.openView is not implemented")
    }
}

class ViewsServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : ViewsService {
    override suspend fun submitViewResponse(viewId: String, request: SubmitViewResponseRequest): SubmitViewResponseResult {
        val response = client.post("$baseUrl/views/$viewId/submit_response") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun openView(request: OpenViewRequest): OpenViewResult {
        val response = client.post("$baseUrl/views/open") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        return when (response.status.value) {
            201 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }
}

@Deprecated("Kept for backward compatibility — use the new service(s).")
interface CommonService {
    suspend fun getUploadParams(): UploadParams {
        throw NotImplementedError("Common.getUploadParams is not implemented")
    }

    suspend fun uploadFile(directUrl: String, request: FileUploadRequest) {
        throw NotImplementedError("Common.uploadFile is not implemented")
    }

    suspend fun listProperties(entityType: SearchEntityType): ListPropertiesResponse {
        throw NotImplementedError("Common.listProperties is not implemented")
    }

    suspend fun requestExport(request: ExportRequest): ChatExport {
        throw NotImplementedError("Common.requestExport is not implemented")
    }

    suspend fun downloadExport(id: Int): String {
        throw NotImplementedError("Common.downloadExport is not implemented")
    }
}

class CommonServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : CommonService {
    override suspend fun getUploadParams(): UploadParams {
        val response = client.post("$baseUrl/uploads")
        return when (response.status.value) {
            201 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun uploadFile(directUrl: String, request: FileUploadRequest) {
        val response = client.submitFormWithBinaryData(
            directUrl,
            formData {
                request.acl?.let { append("acl", it) }
                request.bucket?.let { append("bucket", it) }
                append("Content-Disposition", request.contentDisposition)
                append("policy", request.policy)
                append("x-amz-credential", request.xAmzCredential)
                append("x-amz-algorithm", request.xAmzAlgorithm)
                append("x-amz-date", request.xAmzDate)
                append("x-amz-signature", request.xAmzSignature)
                append("key", request.key)
                append("file", request.file, Headers.build {
                    append(HttpHeaders.ContentDisposition, "filename=\"file\"")
                })
            },
        ) {
            attributes.put(PachcaNoAuth, Unit)
        }
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun listProperties(entityType: SearchEntityType): ListPropertiesResponse {
        val response = client.get("$baseUrl/custom_properties") {
            parameter("entity_type", entityType.value)
        }
        return when (response.status.value) {
            200 -> response.body()
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun requestExport(request: ExportRequest): ChatExport {
        val response = client.post("$baseUrl/chats/exports") {
            contentType(ContentType.Application.Json)
            setBody(request)
            header("Prefer", "return=representation")
        }
        return when (response.status.value) {
            202 -> response.body<ChatExportDataWrapper>().data
            else -> throw errorFromResponse(response)
        }
    }

    override suspend fun downloadExport(id: Int): String {
        val response = client.get("$baseUrl/chats/exports/$id")
        return when (response.status.value) {
            302 -> response.headers[HttpHeaders.Location]
                ?: error("Missing Location header in redirect response")
            else -> throw errorFromResponse(response)
        }
    }
}

@Deprecated("Kept for backward compatibility — use the new service(s).")
interface LinkPreviewsService {
    suspend fun createLinkPreviews(id: Int, request: LinkPreviewsRequest) {
        throw NotImplementedError("Link Previews.createLinkPreviews is not implemented")
    }
}

class LinkPreviewsServiceImpl internal constructor(
    private val baseUrl: String,
    private val client: HttpClient,
) : LinkPreviewsService {
    override suspend fun createLinkPreviews(id: Int, request: LinkPreviewsRequest) {
        val response = client.post("$baseUrl/messages/$id/link_previews") {
            contentType(ContentType.Application.Json)
            setBody(request)
        }
        when (response.status.value) {
            204 -> return
            else -> throw errorFromResponse(response)
        }
    }
}

const val PACHCA_API_URL = "https://api.pachca.com/api/shared/v1"

class PachcaClient private constructor(
    private val _client: HttpClient?,
    val appFunctions: AppFunctionsService,
    val apps: AppsService,
    val bots: BotsService,
    val chats: ChatsService,
    val common: CommonService,
    val company: CompanyService,
    val customProperties: CustomPropertiesService,
    val drafts: DraftsService,
    val files: FilesService,
    val groupTags: GroupTagsService,
    val importantMessages: ImportantMessagesService,
    val linkPreviews: LinkPreviewsService,
    val members: MembersService,
    val messages: MessagesService,
    val oauth: OAuthService,
    val profile: ProfileService,
    val reactions: ReactionsService,
    val readMembers: ReadMembersService,
    val search: SearchService,
    val security: SecurityService,
    val tasks: TasksService,
    val threads: ThreadsService,
    val users: UsersService,
    val views: ViewsService
) : Closeable {

    init {
        _client?.let(::dropAuthorizationOfNoAuthRequests)
    }

    companion object {
        operator fun invoke(
            token: String,
            baseUrl: String = PACHCA_API_URL,
            appFunctions: AppFunctionsService? = null,
            apps: AppsService? = null,
            bots: BotsService? = null,
            chats: ChatsService? = null,
            common: CommonService? = null,
            company: CompanyService? = null,
            customProperties: CustomPropertiesService? = null,
            drafts: DraftsService? = null,
            files: FilesService? = null,
            groupTags: GroupTagsService? = null,
            importantMessages: ImportantMessagesService? = null,
            linkPreviews: LinkPreviewsService? = null,
            members: MembersService? = null,
            messages: MessagesService? = null,
            oauth: OAuthService? = null,
            profile: ProfileService? = null,
            reactions: ReactionsService? = null,
            readMembers: ReadMembersService? = null,
            search: SearchService? = null,
            security: SecurityService? = null,
            tasks: TasksService? = null,
            threads: ThreadsService? = null,
            users: UsersService? = null,
            views: ViewsService? = null
        ): PachcaClient {
            val client = createClient(token)
            return PachcaClient(
                _client = client,
                appFunctions = appFunctions ?: AppFunctionsServiceImpl(baseUrl, client),
                apps = apps ?: AppsServiceImpl(baseUrl, client),
                bots = bots ?: BotsServiceImpl(baseUrl, client),
                chats = chats ?: ChatsServiceImpl(baseUrl, client),
                common = common ?: CommonServiceImpl(baseUrl, client),
                company = company ?: CompanyServiceImpl(baseUrl, client),
                customProperties = customProperties ?: CustomPropertiesServiceImpl(baseUrl, client),
                drafts = drafts ?: DraftsServiceImpl(baseUrl, client),
                files = files ?: FilesServiceImpl(baseUrl, client),
                groupTags = groupTags ?: GroupTagsServiceImpl(baseUrl, client),
                importantMessages = importantMessages ?: ImportantMessagesServiceImpl(baseUrl, client),
                linkPreviews = linkPreviews ?: LinkPreviewsServiceImpl(baseUrl, client),
                members = members ?: MembersServiceImpl(baseUrl, client),
                messages = messages ?: MessagesServiceImpl(baseUrl, client),
                oauth = oauth ?: OAuthServiceImpl(baseUrl, client),
                profile = profile ?: ProfileServiceImpl(baseUrl, client),
                reactions = reactions ?: ReactionsServiceImpl(baseUrl, client),
                readMembers = readMembers ?: ReadMembersServiceImpl(baseUrl, client),
                search = search ?: SearchServiceImpl(baseUrl, client),
                security = security ?: SecurityServiceImpl(baseUrl, client),
                tasks = tasks ?: TasksServiceImpl(baseUrl, client),
                threads = threads ?: ThreadsServiceImpl(baseUrl, client),
                users = users ?: UsersServiceImpl(baseUrl, client),
                views = views ?: ViewsServiceImpl(baseUrl, client)
            )
        }

        fun stub(
            appFunctions: AppFunctionsService = object : AppFunctionsService {},
            apps: AppsService = object : AppsService {},
            bots: BotsService = object : BotsService {},
            chats: ChatsService = object : ChatsService {},
            common: CommonService = object : CommonService {},
            company: CompanyService = object : CompanyService {},
            customProperties: CustomPropertiesService = object : CustomPropertiesService {},
            drafts: DraftsService = object : DraftsService {},
            files: FilesService = object : FilesService {},
            groupTags: GroupTagsService = object : GroupTagsService {},
            importantMessages: ImportantMessagesService = object : ImportantMessagesService {},
            linkPreviews: LinkPreviewsService = object : LinkPreviewsService {},
            members: MembersService = object : MembersService {},
            messages: MessagesService = object : MessagesService {},
            oauth: OAuthService = object : OAuthService {},
            profile: ProfileService = object : ProfileService {},
            reactions: ReactionsService = object : ReactionsService {},
            readMembers: ReadMembersService = object : ReadMembersService {},
            search: SearchService = object : SearchService {},
            security: SecurityService = object : SecurityService {},
            tasks: TasksService = object : TasksService {},
            threads: ThreadsService = object : ThreadsService {},
            users: UsersService = object : UsersService {},
            views: ViewsService = object : ViewsService {}
        ): PachcaClient = PachcaClient(
            _client = null,
            appFunctions = appFunctions,
            apps = apps,
            bots = bots,
            chats = chats,
            common = common,
            company = company,
            customProperties = customProperties,
            drafts = drafts,
            files = files,
            groupTags = groupTags,
            importantMessages = importantMessages,
            linkPreviews = linkPreviews,
            members = members,
            messages = messages,
            oauth = oauth,
            profile = profile,
            reactions = reactions,
            readMembers = readMembers,
            search = search,
            security = security,
            tasks = tasks,
            threads = threads,
            users = users,
            views = views
        )

        // A 5xx says nothing about whether the server already applied the request.
        // These methods are safe to repeat. A retried POST or PATCH could apply
        // twice: POST /messages would send the message again, and the API has no
        // idempotency key. 429 is safe for any method: the request was rejected
        // before it was processed.
        private val idempotentMethods =
            setOf(HttpMethod.Get, HttpMethod.Head, HttpMethod.Options, HttpMethod.Put, HttpMethod.Delete)

        /** Set on a call whose 504 carries the error code `timeout`: the retry leaves it alone. */
        private val queryTimeoutKey = io.ktor.util.AttributeKey<Unit>("PachcaQueryTimeout")

        /**
         * A 504 with the error code `timeout` is a search the server stopped because the query
         * is too heavy: the same query would time out again, so it goes back to the caller at
         * once. A 504 from a proxy has no such code and is retried. `retryIf` cannot read the
         * body, so this interceptor, registered after the retry plugin and so running under it,
         * reads the body of each attempt and marks the call. Ktor keeps the body in memory, so
         * the caller can still read it.
         */
        private fun markQueryTimeouts(client: HttpClient) {
            client.plugin(HttpSend).intercept { request ->
                val call = execute(request)
                if (call.response.status == HttpStatusCode.GatewayTimeout && isQueryTimeout(call.response.bodyAsText())) {
                    call.attributes.put(queryTimeoutKey, Unit)
                }
                call
            }
        }

        private fun isQueryTimeout(body: String): Boolean {
            val element = runCatching { Json.parseToJsonElement(body) }.getOrNull()
            val errors = (element as? kotlinx.serialization.json.JsonObject)?.get("errors") as? kotlinx.serialization.json.JsonArray
            return errors.orEmpty().any { error ->
                val code = (error as? kotlinx.serialization.json.JsonObject)?.get("code") as? kotlinx.serialization.json.JsonPrimitive
                code != null && code.isString && code.content == "timeout"
            }
        }

        private fun createClient(token: String): HttpClient = HttpClient {
            expectSuccess = false
            followRedirects = false
            install(ContentNegotiation) { json(Json { explicitNulls = false; ignoreUnknownKeys = true }) }
            install(HttpRequestRetry) {
                maxRetries = 3
                retryIf { request, response ->
                    val status = response.status.value
                    val retryAfter = response.headers["Retry-After"]?.toLongOrNull()
                    // Only the daily chat limit and the hour-long ban wait longer than a
                    // minute. Retrying those is pointless — it blocks the caller for hours,
                    // and an early retry doubles the pause. Hand the response back instead.
                    val waitsTooLong = status == 429 && retryAfter != null && retryAfter > 60L
                    val serverError = status in setOf(500, 502, 503, 504) &&
                        request.method in idempotentMethods &&
                        !response.call.attributes.contains(queryTimeoutKey)
                    !waitsTooLong && (status == 429 || serverError)
                }
                // Ktor also retries a request that failed with an exception, for any
                // method by default. A POST that failed after reaching the server may
                // already be applied, so only the methods above are retried. Timeouts
                // and cancellation stay unretried, as in the Ktor default.
                retryOnExceptionIf { request, cause ->
                    request.method in idempotentMethods &&
                        cause !is kotlin.coroutines.cancellation.CancellationException &&
                        cause !is HttpRequestTimeoutException &&
                        cause !is io.ktor.client.network.sockets.ConnectTimeoutException &&
                        cause !is java.net.SocketTimeoutException
                }
                delayMillis { retry ->
                    val retryAfter = response?.headers?.get("Retry-After")?.toLongOrNull()
                    // Retry-After is a minimum, not an estimate: waiting less lands the
                    // retry inside a window that is still closed. Jitter only upwards.
                    val jitter = 1 + kotlin.random.Random.nextDouble() * 0.25
                    if (retryAfter != null && response?.status?.value == 429) {
                        (retryAfter * 1000L * jitter).toLong()
                    } else {
                        // Ktor counts retries from 1. A 429 without Retry-After waits 1, 2 and 4 s,
                        // as in the other SDKs, a 5xx and a network error 10, 20 and 40 s.
                        val base = if (response?.status?.value == 429) 1_000L else 10_000L
                        (base * (1L shl (retry - 1)) * jitter).toLong()
                    }
                }
            }
            defaultRequest { bearerAuth(token) }
        }.also(::markQueryTimeouts)
    }

    constructor(
        client: HttpClient,
        baseUrl: String = PACHCA_API_URL,
        appFunctions: AppFunctionsService? = null,
        apps: AppsService? = null,
        bots: BotsService? = null,
        chats: ChatsService? = null,
        common: CommonService? = null,
        company: CompanyService? = null,
        customProperties: CustomPropertiesService? = null,
        drafts: DraftsService? = null,
        files: FilesService? = null,
        groupTags: GroupTagsService? = null,
        importantMessages: ImportantMessagesService? = null,
        linkPreviews: LinkPreviewsService? = null,
        members: MembersService? = null,
        messages: MessagesService? = null,
        oauth: OAuthService? = null,
        profile: ProfileService? = null,
        reactions: ReactionsService? = null,
        readMembers: ReadMembersService? = null,
        search: SearchService? = null,
        security: SecurityService? = null,
        tasks: TasksService? = null,
        threads: ThreadsService? = null,
        users: UsersService? = null,
        views: ViewsService? = null
    ) : this(
        _client = client,
        appFunctions = appFunctions ?: AppFunctionsServiceImpl(baseUrl, client),
        apps = apps ?: AppsServiceImpl(baseUrl, client),
        bots = bots ?: BotsServiceImpl(baseUrl, client),
        chats = chats ?: ChatsServiceImpl(baseUrl, client),
        common = common ?: CommonServiceImpl(baseUrl, client),
        company = company ?: CompanyServiceImpl(baseUrl, client),
        customProperties = customProperties ?: CustomPropertiesServiceImpl(baseUrl, client),
        drafts = drafts ?: DraftsServiceImpl(baseUrl, client),
        files = files ?: FilesServiceImpl(baseUrl, client),
        groupTags = groupTags ?: GroupTagsServiceImpl(baseUrl, client),
        importantMessages = importantMessages ?: ImportantMessagesServiceImpl(baseUrl, client),
        linkPreviews = linkPreviews ?: LinkPreviewsServiceImpl(baseUrl, client),
        members = members ?: MembersServiceImpl(baseUrl, client),
        messages = messages ?: MessagesServiceImpl(baseUrl, client),
        oauth = oauth ?: OAuthServiceImpl(baseUrl, client),
        profile = profile ?: ProfileServiceImpl(baseUrl, client),
        reactions = reactions ?: ReactionsServiceImpl(baseUrl, client),
        readMembers = readMembers ?: ReadMembersServiceImpl(baseUrl, client),
        search = search ?: SearchServiceImpl(baseUrl, client),
        security = security ?: SecurityServiceImpl(baseUrl, client),
        tasks = tasks ?: TasksServiceImpl(baseUrl, client),
        threads = threads ?: ThreadsServiceImpl(baseUrl, client),
        users = users ?: UsersServiceImpl(baseUrl, client),
        views = views ?: ViewsServiceImpl(baseUrl, client)
    )

    override fun close() {
        _client?.close()
    }
}

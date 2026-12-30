import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
#if canImport(CryptoKit)
import CryptoKit
#elseif canImport(Crypto)
import Crypto
#endif

private func pachcaNotImplemented(_ method: String) -> Error {
    NSError(domain: "PachcaClient", code: 1, userInfo: [NSLocalizedDescriptionKey: method + " is not implemented"])
}

/// Percent-encodes a form or query value: only unreserved ASCII stays as is.
func pachcaFormEncode(_ value: String) -> String {
    let unreserved = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._~")
    return value.addingPercentEncoding(withAllowedCharacters: unreserved) ?? value
}

/// A form body (application/x-www-form-urlencoded): the fields go by their wire names, empty ones are left out.
func pachcaFormBody<T: Encodable>(_ value: T) throws -> Data {
    let object = try JSONSerialization.jsonObject(with: serialize(value)) as? [String: Any] ?? [:]
    let pairs = object.compactMap { key, item -> String? in
        if item is NSNull { return nil }
        // Numbers and booleans go as their JSON text: true, not 1
        let text = item as? String
            ?? (try? JSONSerialization.data(withJSONObject: item, options: .fragmentsAllowed))
                .flatMap { String(data: $0, encoding: .utf8) }
            ?? "\(item)"
        return "\(key)=\(pachcaFormEncode(text))"
    }
    return Data(pairs.joined(separator: "&").utf8)
}

/// An error body is either {"errors": [...]} or the OAuth form {"error", "error_description"},
/// which also comes with 400 and 403 (insufficient_scope, invalid_grant). The body decides the type.
/// An empty body or one that is not JSON gives an ApiError with no errors. The status code stays in statusCode.
func pachcaErrorFromResponse(_ statusCode: Int, _ data: Data) -> Error {
    if let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
       object["errors"] == nil, let code = object["error"] as? String {
        return OAuthError(error: OAuthErrorCode(code), errorDescription: object["error_description"] as? String ?? "")
    }
    var apiError = (try? deserialize(ApiError.self, from: data)) ?? ApiError(errors: [])
    apiError.statusCode = statusCode
    return apiError
}

/// The authorization link and the PKCE pair of the OAuth flow.
public enum PachcaOAuth {
    public static let authorizeURL = "https://app.pachca.com/apps/authorize"

    /// Keep `codeVerifier` until the code exchange, put `codeChallenge` into the link.
    public struct PKCE {
        public let codeVerifier: String
        public let codeChallenge: String
    }

    /// The authorization link for a message button: the consent screen with PKCE (S256).
    public static func buildAuthorizeURL(
        clientId: String,
        redirectUri: String,
        state: String,
        codeChallenge: String,
        authorizeURL: String = PachcaOAuth.authorizeURL
    ) -> String {
        let query = [
            ("client_id", clientId),
            ("redirect_uri", redirectUri),
            ("response_type", "code"),
            ("state", state),
            ("code_challenge", codeChallenge),
            ("code_challenge_method", "S256"),
        ].map { "\($0.0)=\(pachcaFormEncode($0.1))" }.joined(separator: "&")
        return "\(authorizeURL)?\(query)"
    }

    #if canImport(CryptoKit) || canImport(Crypto)
    /// A random code verifier and its SHA-256 challenge.
    public static func createPKCE() -> PKCE {
        var generator = SystemRandomNumberGenerator()
        let bytes = (0..<32).map { _ in UInt8.random(in: .min ... .max, using: &generator) }
        let verifier = base64URL(Data(bytes))
        let digest = SHA256.hash(data: Data(verifier.utf8))
        return PKCE(codeVerifier: verifier, codeChallenge: base64URL(Data(digest)))
    }
    #endif

    private static func base64URL(_ data: Data) -> String {
        data.base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }
}

private func pachcaParseWebhookDate(_ value: String) -> Date? {
    let fractionalFormatter = ISO8601DateFormatter()
    fractionalFormatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    if let date = fractionalFormatter.date(from: value) { return date }
    return ISO8601DateFormatter().date(from: value)
}

open class AppFunctionsService {
    public init() {}

    open func listAppFunctions(appId: String) async throws -> ListAppFunctionsResponse {
        throw pachcaNotImplemented("App functions.listAppFunctions")
    }

    open func readAppFunction(appId: String, fn: String, args: String? = nil) async throws -> String {
        throw pachcaNotImplemented("App functions.readAppFunction")
    }

    open func searchAppFunctions(appId: String, query: String) async throws -> SearchAppFunctionsResponse {
        throw pachcaNotImplemented("App functions.searchAppFunctions")
    }

    open func callAppFunction(appId: String, fn: String, request body: AppFunctionCallRequest) async throws -> String {
        throw pachcaNotImplemented("App functions.callAppFunction")
    }
}

public final class AppFunctionsServiceImpl: AppFunctionsService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func listAppFunctions(appId: String) async throws -> ListAppFunctionsResponse {
        var request = URLRequest(url: URL(string: "\(baseURL)/app_functions/\(appId)")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListAppFunctionsResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func readAppFunction(appId: String, fn: String, args: String? = nil) async throws -> String {
        var components = URLComponents(string: "\(baseURL)/app_functions/\(appId)/\(fn)")!
        var queryItems: [URLQueryItem] = []
        if let args { queryItems.append(URLQueryItem(name: "args", value: String(args))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(String.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func searchAppFunctions(appId: String, query: String) async throws -> SearchAppFunctionsResponse {
        var components = URLComponents(string: "\(baseURL)/app_functions/\(appId)/search")!
        var queryItems: [URLQueryItem] = []
        queryItems.append(URLQueryItem(name: "query", value: String(query)))
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(SearchAppFunctionsResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func callAppFunction(appId: String, fn: String, request body: AppFunctionCallRequest) async throws -> String {
        var request = URLRequest(url: URL(string: "\(baseURL)/app_functions/\(appId)/\(fn)")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(String.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }
}

open class AppsService {
    public init() {}

    open func listApps() async throws -> ListAppsResponse {
        throw pachcaNotImplemented("Apps.listApps")
    }

    open func getApp(id: String) async throws -> PachcaApp {
        throw pachcaNotImplemented("Apps.getApp")
    }

    open func getAppAccess(id: String) async throws -> AppAccess {
        throw pachcaNotImplemented("Apps.getAppAccess")
    }

    open func listAppAudiences(id: String) async throws -> ListAppAudiencesResponse {
        throw pachcaNotImplemented("Apps.listAppAudiences")
    }

    open func listAppBots(id: String) async throws -> ListAppBotsResponse {
        throw pachcaNotImplemented("Apps.listAppBots")
    }

    open func listAppConnectors(id: String) async throws -> ListAppConnectorsResponse {
        throw pachcaNotImplemented("Apps.listAppConnectors")
    }

    open func listAppFunctionContracts(id: String) async throws -> ListAppFunctionContractsResponse {
        throw pachcaNotImplemented("Apps.listAppFunctionContracts")
    }

    open func getAppDependencies(id: String) async throws -> GetAppDependenciesResponse {
        throw pachcaNotImplemented("Apps.getAppDependencies")
    }

    open func getAppLimits(id: String) async throws -> AppLimits {
        throw pachcaNotImplemented("Apps.getAppLimits")
    }

    open func listAppLogs(id: String, n: Int? = nil) async throws -> ListAppLogsResponse {
        throw pachcaNotImplemented("Apps.listAppLogs")
    }

    open func listAppSchedules(id: String) async throws -> ListAppSchedulesResponse {
        throw pachcaNotImplemented("Apps.listAppSchedules")
    }

    open func listAppSecrets(id: String) async throws -> ListAppSecretsResponse {
        throw pachcaNotImplemented("Apps.listAppSecrets")
    }

    open func getAppSource(id: String) async throws -> AppSource {
        throw pachcaNotImplemented("Apps.getAppSource")
    }

    open func searchApps(query: String) async throws -> SearchAppsResponse {
        throw pachcaNotImplemented("Apps.searchApps")
    }

    open func createApp(request body: AppCreateRequest) async throws -> PachcaApp {
        throw pachcaNotImplemented("Apps.createApp")
    }

    open func cancelAppSchedule(id: String, scheduleId: String) async throws -> Void {
        throw pachcaNotImplemented("Apps.cancelAppSchedule")
    }

    open func pauseAppSchedule(id: String, scheduleId: String) async throws -> Void {
        throw pachcaNotImplemented("Apps.pauseAppSchedule")
    }

    open func resumeAppSchedule(id: String, scheduleId: String) async throws -> Void {
        throw pachcaNotImplemented("Apps.resumeAppSchedule")
    }

    open func stopAppSchedule(id: String, scheduleId: String) async throws -> Void {
        throw pachcaNotImplemented("Apps.stopAppSchedule")
    }

    open func createAppVersion(id: String, request body: AppVersionRequest) async throws -> AppRelease {
        throw pachcaNotImplemented("Apps.createAppVersion")
    }

    open func updateApp(id: String, request body: AppUpdateRequest) async throws -> PachcaApp {
        throw pachcaNotImplemented("Apps.updateApp")
    }

    open func updateAppAccess(id: String, rules: [AppAudienceRule]) async throws -> AppAccess {
        throw pachcaNotImplemented("Apps.updateAppAccess")
    }

    open func updateAppAudience(id: String, name: String, rules: [AppAudienceRule]) async throws -> UpdateAppAudienceResponse {
        throw pachcaNotImplemented("Apps.updateAppAudience")
    }

    open func setAppBot(id: String, name: String, request body: AppBotRequest) async throws -> Void {
        throw pachcaNotImplemented("Apps.setAppBot")
    }

    open func setAppConnector(id: String, name: String, request body: AppConnectorRequest) async throws -> Void {
        throw pachcaNotImplemented("Apps.setAppConnector")
    }

    open func setAppSecret(id: String, name: String, value: String) async throws -> Void {
        throw pachcaNotImplemented("Apps.setAppSecret")
    }

    open func deleteApp(id: String) async throws -> Void {
        throw pachcaNotImplemented("Apps.deleteApp")
    }

    open func deleteAppBot(id: String, name: String) async throws -> Void {
        throw pachcaNotImplemented("Apps.deleteAppBot")
    }

    open func deleteAppConnector(id: String, name: String) async throws -> Void {
        throw pachcaNotImplemented("Apps.deleteAppConnector")
    }

    open func deleteAppSecret(id: String, name: String) async throws -> Void {
        throw pachcaNotImplemented("Apps.deleteAppSecret")
    }
}

public final class AppsServiceImpl: AppsService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func listApps() async throws -> ListAppsResponse {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListAppsResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func getApp(id: String) async throws -> PachcaApp {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(PachcaAppDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func getAppAccess(id: String) async throws -> AppAccess {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/access")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(AppAccessDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listAppAudiences(id: String) async throws -> ListAppAudiencesResponse {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/audiences")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListAppAudiencesResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listAppBots(id: String) async throws -> ListAppBotsResponse {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/bots")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListAppBotsResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listAppConnectors(id: String) async throws -> ListAppConnectorsResponse {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/connectors")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListAppConnectorsResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listAppFunctionContracts(id: String) async throws -> ListAppFunctionContractsResponse {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/contract")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListAppFunctionContractsResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func getAppDependencies(id: String) async throws -> GetAppDependenciesResponse {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/dependencies")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(GetAppDependenciesResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func getAppLimits(id: String) async throws -> AppLimits {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/limits")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(AppLimitsDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listAppLogs(id: String, n: Int? = nil) async throws -> ListAppLogsResponse {
        var components = URLComponents(string: "\(baseURL)/apps/\(id)/logs")!
        var queryItems: [URLQueryItem] = []
        if let n { queryItems.append(URLQueryItem(name: "n", value: String(n))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListAppLogsResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listAppSchedules(id: String) async throws -> ListAppSchedulesResponse {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/schedules")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListAppSchedulesResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listAppSecrets(id: String) async throws -> ListAppSecretsResponse {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/secrets")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListAppSecretsResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func getAppSource(id: String) async throws -> AppSource {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/source")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(AppSourceDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func searchApps(query: String) async throws -> SearchAppsResponse {
        var components = URLComponents(string: "\(baseURL)/apps/search")!
        var queryItems: [URLQueryItem] = []
        queryItems.append(URLQueryItem(name: "query", value: String(query)))
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(SearchAppsResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func createApp(request body: AppCreateRequest) async throws -> PachcaApp {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 201:
            return try deserialize(PachcaAppDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func cancelAppSchedule(id: String, scheduleId: String) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/schedules/\(scheduleId)/cancel")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func pauseAppSchedule(id: String, scheduleId: String) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/schedules/\(scheduleId)/pause")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func resumeAppSchedule(id: String, scheduleId: String) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/schedules/\(scheduleId)/resume")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func stopAppSchedule(id: String, scheduleId: String) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/schedules/\(scheduleId)/stop")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func createAppVersion(id: String, request body: AppVersionRequest) async throws -> AppRelease {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/versions")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(AppReleaseDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func updateApp(id: String, request body: AppUpdateRequest) async throws -> PachcaApp {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(PachcaAppDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func updateAppAccess(id: String, rules: [AppAudienceRule]) async throws -> AppAccess {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/access")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["rules": rules])
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(AppAccessDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func updateAppAudience(id: String, name: String, rules: [AppAudienceRule]) async throws -> UpdateAppAudienceResponse {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/audiences/\(name)")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["rules": rules])
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(UpdateAppAudienceResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func setAppBot(id: String, name: String, request body: AppBotRequest) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/bots/\(name)")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func setAppConnector(id: String, name: String, request body: AppConnectorRequest) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/connectors/\(name)")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func setAppSecret(id: String, name: String, value: String) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/secrets/\(name)")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["value": value])
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func deleteApp(id: String) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func deleteAppBot(id: String, name: String) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/bots/\(name)")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func deleteAppConnector(id: String, name: String) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/connectors/\(name)")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func deleteAppSecret(id: String, name: String) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/apps/\(id)/secrets/\(name)")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }
}

open class SecurityService {
    public init() {}

    open func getAuditEvents(startTime: String? = nil, endTime: String? = nil, eventKey: AuditEventKey? = nil, actorId: String? = nil, actorType: String? = nil, entityId: String? = nil, entityType: String? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> GetAuditEventsResponse {
        throw pachcaNotImplemented("Security.getAuditEvents")
    }

    open func getAuditEventsAll(startTime: String? = nil, endTime: String? = nil, eventKey: AuditEventKey? = nil, actorId: String? = nil, actorType: String? = nil, entityId: String? = nil, entityType: String? = nil, limit: Int? = nil) async throws -> [AuditEvent] {
        throw pachcaNotImplemented("Security.getAuditEventsAll")
    }
}

public final class SecurityServiceImpl: SecurityService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func getAuditEvents(startTime: String? = nil, endTime: String? = nil, eventKey: AuditEventKey? = nil, actorId: String? = nil, actorType: String? = nil, entityId: String? = nil, entityType: String? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> GetAuditEventsResponse {
        var components = URLComponents(string: "\(baseURL)/audit_events")!
        var queryItems: [URLQueryItem] = []
        if let startTime { queryItems.append(URLQueryItem(name: "start_time", value: String(startTime))) }
        if let endTime { queryItems.append(URLQueryItem(name: "end_time", value: String(endTime))) }
        if let eventKey { queryItems.append(URLQueryItem(name: "event_key", value: eventKey.rawValue)) }
        if let actorId { queryItems.append(URLQueryItem(name: "actor_id", value: String(actorId))) }
        if let actorType { queryItems.append(URLQueryItem(name: "actor_type", value: String(actorType))) }
        if let entityId { queryItems.append(URLQueryItem(name: "entity_id", value: String(entityId))) }
        if let entityType { queryItems.append(URLQueryItem(name: "entity_type", value: String(entityType))) }
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(GetAuditEventsResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func getAuditEventsAll(startTime: String? = nil, endTime: String? = nil, eventKey: AuditEventKey? = nil, actorId: String? = nil, actorType: String? = nil, entityId: String? = nil, entityType: String? = nil, limit: Int? = nil) async throws -> [AuditEvent] {
        var items: [AuditEvent] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await getAuditEvents(startTime: startTime, endTime: endTime, eventKey: eventKey, actorId: actorId, actorType: actorType, entityId: entityId, entityType: entityType, limit: limit, cursor: cursor)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?? true
        }
        return items
    }
}

open class BotsService {
    public init() {}

    open func listBots(query: String? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> ListBotsResponse {
        throw pachcaNotImplemented("Bots.listBots")
    }

    open func listBotsAll(query: String? = nil, limit: Int? = nil) async throws -> [BotResponse] {
        throw pachcaNotImplemented("Bots.listBotsAll")
    }

    open func getBot(id: Int) async throws -> BotResponse {
        throw pachcaNotImplemented("Bots.getBot")
    }

    open func getBotScopes(id: Int) async throws -> BotScopeCatalog {
        throw pachcaNotImplemented("Bots.getBotScopes")
    }

    open func listBotTokens(id: Int, limit: Int? = nil, cursor: String? = nil) async throws -> ListBotTokensResponse {
        throw pachcaNotImplemented("Bots.listBotTokens")
    }

    open func listBotTokensAll(id: Int, limit: Int? = nil) async throws -> [BotAccessToken] {
        throw pachcaNotImplemented("Bots.listBotTokensAll")
    }

    open func listCompanyBots(query: String? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> ListCompanyBotsResponse {
        throw pachcaNotImplemented("Bots.listCompanyBots")
    }

    open func listCompanyBotsAll(query: String? = nil, limit: Int? = nil) async throws -> [CompanyBotResponse] {
        throw pachcaNotImplemented("Bots.listCompanyBotsAll")
    }

    open func getWebhookEvents(limit: Int? = nil, cursor: String? = nil) async throws -> GetWebhookEventsResponse {
        throw pachcaNotImplemented("Bots.getWebhookEvents")
    }

    open func getWebhookEventsAll(limit: Int? = nil) async throws -> [WebhookEvent] {
        throw pachcaNotImplemented("Bots.getWebhookEventsAll")
    }

    open func pollWebhookEvents(
        limit: Int? = 50,
        interval: TimeInterval = 5,
        createdAfter: Date? = nil,
        maxSeenDeliveryIds: Int = 5_000
    ) -> AsyncThrowingStream<WebhookEvent, Error> {
        AsyncThrowingStream { continuation in
            let task = _Concurrency.Task {
                do {
                    guard maxSeenDeliveryIds > 0 else {
                        throw NSError(domain: "PachcaClient", code: 1, userInfo: [NSLocalizedDescriptionKey: "maxSeenDeliveryIds must be greater than 0"])
                    }

                    let effectiveCreatedAfter = createdAfter ?? Date()
                    var seenIdOrder: [String] = []
                    var seenIds = Set<String>()

                    func remember(_ id: String) -> Bool {
                        guard seenIds.insert(id).inserted else { return false }
                        seenIdOrder.append(id)
                        while seenIdOrder.count > maxSeenDeliveryIds {
                            seenIds.remove(seenIdOrder.removeFirst())
                        }
                        return true
                    }

                    while !_Concurrency.Task.isCancelled {
                        var cursor: String? = nil
                        var hasNext = true
                        while hasNext && !_Concurrency.Task.isCancelled {
                            let response = try await getWebhookEvents(limit: limit, cursor: cursor)
                            var pageHasRecentEvents = false
                            for event in response.data.reversed() {
                                let matchesCreatedAfter = pachcaParseWebhookDate(event.createdAt).map { $0 >= effectiveCreatedAfter } == true
                                if matchesCreatedAfter {
                                    pageHasRecentEvents = true
                                }
                                if matchesCreatedAfter && remember(event.id) {
                                    continuation.yield(event)
                                }
                            }
                            hasNext = (response.meta.paginate.hasNext ?? !response.data.isEmpty) && pageHasRecentEvents
                            cursor = response.meta.paginate.nextPage
                        }
                        try await _Concurrency.Task.sleep(nanoseconds: UInt64(max(interval, 0) * 1_000_000_000))
                    }
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: error)
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    open func pollWebhookPayloads(
        limit: Int? = 50,
        interval: TimeInterval = 5,
        createdAfter: Date? = nil,
        maxSeenDeliveryIds: Int = 5_000,
        includePayload: @escaping (WebhookPayloadUnion) -> Bool = { _ in true }
    ) -> AsyncThrowingStream<WebhookPayloadUnion, Error> {
        AsyncThrowingStream { continuation in
            let task = _Concurrency.Task {
                do {
                    for try await event in pollWebhookEvents(
                        limit: limit,
                        interval: interval,
                        createdAfter: createdAfter,
                        maxSeenDeliveryIds: maxSeenDeliveryIds
                    ) {
                        if includePayload(event.payload) {
                            continuation.yield(event.payload)
                        }
                    }
                    continuation.finish()
                } catch {
                    continuation.finish(throwing: error)
                }
            }
            continuation.onTermination = { _ in task.cancel() }
        }
    }

    open func getWebhookEventsStream() async throws -> WebhookEventsStream {
        throw pachcaNotImplemented("Bots.getWebhookEventsStream")
    }

    open func selfRecreateBotToken() async throws -> BotSelfTokenResponse {
        throw pachcaNotImplemented("Bots.selfRecreateBotToken")
    }

    open func createBot(request body: BotCreateRequest) async throws -> BotCreateResponse {
        throw pachcaNotImplemented("Bots.createBot")
    }

    open func recreateBotToken(id: Int) async throws -> BotCreateResponse {
        throw pachcaNotImplemented("Bots.recreateBotToken")
    }

    open func rotateBotClientSecret(id: Int) async throws -> BotResponse {
        throw pachcaNotImplemented("Bots.rotateBotClientSecret")
    }

    open func createBotToken(id: Int, request body: BotTokenCreateRequest) async throws -> BotAccessToken {
        throw pachcaNotImplemented("Bots.createBotToken")
    }

    open func reissueBotToken(id: Int, tokenId: Int64) async throws -> BotAccessToken {
        throw pachcaNotImplemented("Bots.reissueBotToken")
    }

    open func selfUpdateBotWebhook(request body: BotWebhookSelfUpdateRequest) async throws -> BotSelfResponse {
        throw pachcaNotImplemented("Bots.selfUpdateBotWebhook")
    }

    open func updateBot(id: Int, request body: BotUpdateRequest) async throws -> BotResponse {
        throw pachcaNotImplemented("Bots.updateBot")
    }

    open func updateBotAvatar(id: Int, image: Data) async throws -> AvatarData {
        throw pachcaNotImplemented("Bots.updateBotAvatar")
    }

    open func updateBotToken(id: Int, tokenId: Int64, request body: BotTokenUpdateRequest) async throws -> BotAccessToken {
        throw pachcaNotImplemented("Bots.updateBotToken")
    }

    open func deleteBot(id: Int) async throws -> Void {
        throw pachcaNotImplemented("Bots.deleteBot")
    }

    open func deleteBotAvatar(id: Int) async throws -> Void {
        throw pachcaNotImplemented("Bots.deleteBotAvatar")
    }

    open func deleteBotToken(id: Int, tokenId: Int64) async throws -> Void {
        throw pachcaNotImplemented("Bots.deleteBotToken")
    }

    open func deleteWebhookEvent(id: String) async throws -> Void {
        throw pachcaNotImplemented("Bots.deleteWebhookEvent")
    }
}

public final class BotsServiceImpl: BotsService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func listBots(query: String? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> ListBotsResponse {
        var components = URLComponents(string: "\(baseURL)/bots")!
        var queryItems: [URLQueryItem] = []
        if let query { queryItems.append(URLQueryItem(name: "query", value: String(query))) }
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListBotsResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listBotsAll(query: String? = nil, limit: Int? = nil) async throws -> [BotResponse] {
        var items: [BotResponse] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await listBots(query: query, limit: limit, cursor: cursor)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?? true
        }
        return items
    }

    public override func getBot(id: Int) async throws -> BotResponse {
        var request = URLRequest(url: URL(string: "\(baseURL)/bots/\(id)")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(BotResponseDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func getBotScopes(id: Int) async throws -> BotScopeCatalog {
        var request = URLRequest(url: URL(string: "\(baseURL)/bots/\(id)/scopes")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(BotScopeCatalog.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listBotTokens(id: Int, limit: Int? = nil, cursor: String? = nil) async throws -> ListBotTokensResponse {
        var components = URLComponents(string: "\(baseURL)/bots/\(id)/tokens")!
        var queryItems: [URLQueryItem] = []
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListBotTokensResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listBotTokensAll(id: Int, limit: Int? = nil) async throws -> [BotAccessToken] {
        var items: [BotAccessToken] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await listBotTokens(id: id, limit: limit, cursor: cursor)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?? true
        }
        return items
    }

    public override func listCompanyBots(query: String? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> ListCompanyBotsResponse {
        var components = URLComponents(string: "\(baseURL)/company/bots")!
        var queryItems: [URLQueryItem] = []
        if let query { queryItems.append(URLQueryItem(name: "query", value: String(query))) }
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListCompanyBotsResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listCompanyBotsAll(query: String? = nil, limit: Int? = nil) async throws -> [CompanyBotResponse] {
        var items: [CompanyBotResponse] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await listCompanyBots(query: query, limit: limit, cursor: cursor)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?? true
        }
        return items
    }

    public override func getWebhookEvents(limit: Int? = nil, cursor: String? = nil) async throws -> GetWebhookEventsResponse {
        var components = URLComponents(string: "\(baseURL)/webhooks/events")!
        var queryItems: [URLQueryItem] = []
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(GetWebhookEventsResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func getWebhookEventsAll(limit: Int? = nil) async throws -> [WebhookEvent] {
        var items: [WebhookEvent] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await getWebhookEvents(limit: limit, cursor: cursor)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?? true
        }
        return items
    }

    public override func getWebhookEventsStream() async throws -> WebhookEventsStream {
        var request = URLRequest(url: URL(string: "\(baseURL)/webhooks/events/stream")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(WebhookEventsStreamDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func selfRecreateBotToken() async throws -> BotSelfTokenResponse {
        var request = URLRequest(url: URL(string: "\(baseURL)/bot/recreate_token")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(BotSelfTokenResponseDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func createBot(request body: BotCreateRequest) async throws -> BotCreateResponse {
        var request = URLRequest(url: URL(string: "\(baseURL)/bots")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 201:
            return try deserialize(BotCreateResponseDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func recreateBotToken(id: Int) async throws -> BotCreateResponse {
        var request = URLRequest(url: URL(string: "\(baseURL)/bots/\(id)/recreate_token")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(BotCreateResponseDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func rotateBotClientSecret(id: Int) async throws -> BotResponse {
        var request = URLRequest(url: URL(string: "\(baseURL)/bots/\(id)/rotate_client_secret")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(BotResponseDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func createBotToken(id: Int, request body: BotTokenCreateRequest) async throws -> BotAccessToken {
        var request = URLRequest(url: URL(string: "\(baseURL)/bots/\(id)/tokens")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 201:
            return try deserialize(BotAccessTokenDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func reissueBotToken(id: Int, tokenId: Int64) async throws -> BotAccessToken {
        var request = URLRequest(url: URL(string: "\(baseURL)/bots/\(id)/tokens/\(tokenId)/reissue")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(BotAccessTokenDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func selfUpdateBotWebhook(request body: BotWebhookSelfUpdateRequest) async throws -> BotSelfResponse {
        var request = URLRequest(url: URL(string: "\(baseURL)/bot/webhook")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(BotSelfResponseDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func updateBot(id: Int, request body: BotUpdateRequest) async throws -> BotResponse {
        var request = URLRequest(url: URL(string: "\(baseURL)/bots/\(id)")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(BotResponseDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func updateBotAvatar(id: Int, image: Data) async throws -> AvatarData {
        var request = URLRequest(url: URL(string: "\(baseURL)/bots/\(id)/avatar")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let boundary = UUID().uuidString
        request.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
        var data = Data()
        func appendField(_ name: String, _ value: String) {
            data.append("--\(boundary)\r\n".data(using: .utf8)!)
            data.append("Content-Disposition: form-data; name=\"\(name)\"\r\n\r\n".data(using: .utf8)!)
            data.append("\(value)\r\n".data(using: .utf8)!)
        }
        data.append("--\(boundary)\r\n".data(using: .utf8)!)
        data.append("Content-Disposition: form-data; name=\"image\"; filename=\"upload\"\r\n".data(using: .utf8)!)
        data.append("Content-Type: application/octet-stream\r\n\r\n".data(using: .utf8)!)
        data.append(image)
        data.append("\r\n".data(using: .utf8)!)
        data.append("--\(boundary)--\r\n".data(using: .utf8)!)
        request.httpBody = data
        let (responseData, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(AvatarDataDataWrapper.self, from: responseData).data
        default:
            throw pachcaErrorFromResponse(statusCode, responseData)
        }
    }

    public override func updateBotToken(id: Int, tokenId: Int64, request body: BotTokenUpdateRequest) async throws -> BotAccessToken {
        var request = URLRequest(url: URL(string: "\(baseURL)/bots/\(id)/tokens/\(tokenId)")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(BotAccessTokenDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func deleteBot(id: Int) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/bots/\(id)")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func deleteBotAvatar(id: Int) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/bots/\(id)/avatar")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func deleteBotToken(id: Int, tokenId: Int64) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/bots/\(id)/tokens/\(tokenId)")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func deleteWebhookEvent(id: String) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/webhooks/events/\(id)")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }
}

open class ChatsService {
    public init() {}

    open func listChats(sort: ChatSortField? = nil, order: SortOrder? = nil, availability: ChatAvailability? = nil, archived: Bool? = nil, lastMessageAtAfter: String? = nil, lastMessageAtBefore: String? = nil, personal: Bool? = nil, unread: Bool? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> ListChatsResponse {
        throw pachcaNotImplemented("Chats.listChats")
    }

    open func listChatsAll(sort: ChatSortField? = nil, order: SortOrder? = nil, availability: ChatAvailability? = nil, archived: Bool? = nil, lastMessageAtAfter: String? = nil, lastMessageAtBefore: String? = nil, personal: Bool? = nil, unread: Bool? = nil, limit: Int? = nil) async throws -> [Chat] {
        throw pachcaNotImplemented("Chats.listChatsAll")
    }

    open func getChat(id: Int) async throws -> Chat {
        throw pachcaNotImplemented("Chats.getChat")
    }

    open func downloadExport(id: Int) async throws -> String {
        throw pachcaNotImplemented("Chats.downloadExport")
    }

    open func listCompanyChats(activity: ChatActivity? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> ListCompanyChatsResponse {
        throw pachcaNotImplemented("Chats.listCompanyChats")
    }

    open func listCompanyChatsAll(activity: ChatActivity? = nil, limit: Int? = nil) async throws -> [Chat] {
        throw pachcaNotImplemented("Chats.listCompanyChatsAll")
    }

    open func createChat(request body: ChatCreateRequest) async throws -> CreateChatResponse {
        throw pachcaNotImplemented("Chats.createChat")
    }

    open func requestExport(request body: ExportRequest) async throws -> ChatExport {
        throw pachcaNotImplemented("Chats.requestExport")
    }

    open func createVideoRoomLink(request body: VideoRoomLinkCreateRequest) async throws -> VideoRoomLink {
        throw pachcaNotImplemented("Chats.createVideoRoomLink")
    }

    open func updateChat(id: Int, request body: ChatUpdateRequest) async throws -> Chat {
        throw pachcaNotImplemented("Chats.updateChat")
    }

    open func archiveChat(id: Int) async throws -> Void {
        throw pachcaNotImplemented("Chats.archiveChat")
    }

    open func updateChatAvatar(id: Int, image: Data) async throws -> AvatarData {
        throw pachcaNotImplemented("Chats.updateChatAvatar")
    }

    open func markChatRead(id: Int) async throws -> ChatReadPosition {
        throw pachcaNotImplemented("Chats.markChatRead")
    }

    open func unarchiveChat(id: Int) async throws -> Void {
        throw pachcaNotImplemented("Chats.unarchiveChat")
    }

    open func markChatUnread(id: Int, request body: MarkChatUnreadRequest) async throws -> Void {
        throw pachcaNotImplemented("Chats.markChatUnread")
    }

    open func deleteChatAvatar(id: Int) async throws -> Void {
        throw pachcaNotImplemented("Chats.deleteChatAvatar")
    }
}

public final class ChatsServiceImpl: ChatsService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func listChats(sort: ChatSortField? = nil, order: SortOrder? = nil, availability: ChatAvailability? = nil, archived: Bool? = nil, lastMessageAtAfter: String? = nil, lastMessageAtBefore: String? = nil, personal: Bool? = nil, unread: Bool? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> ListChatsResponse {
        var components = URLComponents(string: "\(baseURL)/chats")!
        var queryItems: [URLQueryItem] = []
        if let sort { queryItems.append(URLQueryItem(name: "sort", value: sort.rawValue)) }
        if let order { queryItems.append(URLQueryItem(name: "order", value: order.rawValue)) }
        if let availability { queryItems.append(URLQueryItem(name: "availability", value: availability.rawValue)) }
        if let archived { queryItems.append(URLQueryItem(name: "archived", value: String(archived))) }
        if let lastMessageAtAfter { queryItems.append(URLQueryItem(name: "last_message_at_after", value: String(lastMessageAtAfter))) }
        if let lastMessageAtBefore { queryItems.append(URLQueryItem(name: "last_message_at_before", value: String(lastMessageAtBefore))) }
        if let personal { queryItems.append(URLQueryItem(name: "personal", value: String(personal))) }
        if let unread { queryItems.append(URLQueryItem(name: "unread", value: String(unread))) }
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListChatsResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listChatsAll(sort: ChatSortField? = nil, order: SortOrder? = nil, availability: ChatAvailability? = nil, archived: Bool? = nil, lastMessageAtAfter: String? = nil, lastMessageAtBefore: String? = nil, personal: Bool? = nil, unread: Bool? = nil, limit: Int? = nil) async throws -> [Chat] {
        var items: [Chat] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await listChats(sort: sort, order: order, availability: availability, archived: archived, lastMessageAtAfter: lastMessageAtAfter, lastMessageAtBefore: lastMessageAtBefore, personal: personal, unread: unread, limit: limit, cursor: cursor)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?? true
        }
        return items
    }

    public override func getChat(id: Int) async throws -> Chat {
        var request = URLRequest(url: URL(string: "\(baseURL)/chats/\(id)")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ChatDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func downloadExport(id: Int) async throws -> String {
        var request = URLRequest(url: URL(string: "\(baseURL)/chats/exports/\(id)")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let delegate = RedirectPreventer()
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request, delegate: delegate)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 302:
            guard let location = (urlResponse as? HTTPURLResponse)?.value(forHTTPHeaderField: "Location") else {
                throw URLError(.badServerResponse)
            }
            return location
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listCompanyChats(activity: ChatActivity? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> ListCompanyChatsResponse {
        var components = URLComponents(string: "\(baseURL)/company/chats")!
        var queryItems: [URLQueryItem] = []
        if let activity { queryItems.append(URLQueryItem(name: "activity", value: activity.rawValue)) }
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListCompanyChatsResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listCompanyChatsAll(activity: ChatActivity? = nil, limit: Int? = nil) async throws -> [Chat] {
        var items: [Chat] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await listCompanyChats(activity: activity, limit: limit, cursor: cursor)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?? true
        }
        return items
    }

    public override func createChat(request body: ChatCreateRequest) async throws -> CreateChatResponse {
        var request = URLRequest(url: URL(string: "\(baseURL)/chats")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 201:
            return try deserialize(CreateChatResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func requestExport(request body: ExportRequest) async throws -> ChatExport {
        var request = URLRequest(url: URL(string: "\(baseURL)/chats/exports")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("return=representation", forHTTPHeaderField: "Prefer")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 202:
            return try deserialize(ChatExportDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func createVideoRoomLink(request body: VideoRoomLinkCreateRequest) async throws -> VideoRoomLink {
        var request = URLRequest(url: URL(string: "\(baseURL)/video_room_links")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 201:
            return try deserialize(VideoRoomLinkDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func updateChat(id: Int, request body: ChatUpdateRequest) async throws -> Chat {
        var request = URLRequest(url: URL(string: "\(baseURL)/chats/\(id)")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ChatDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func archiveChat(id: Int) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/chats/\(id)/archive")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func updateChatAvatar(id: Int, image: Data) async throws -> AvatarData {
        var request = URLRequest(url: URL(string: "\(baseURL)/chats/\(id)/avatar")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let boundary = UUID().uuidString
        request.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
        var data = Data()
        func appendField(_ name: String, _ value: String) {
            data.append("--\(boundary)\r\n".data(using: .utf8)!)
            data.append("Content-Disposition: form-data; name=\"\(name)\"\r\n\r\n".data(using: .utf8)!)
            data.append("\(value)\r\n".data(using: .utf8)!)
        }
        data.append("--\(boundary)\r\n".data(using: .utf8)!)
        data.append("Content-Disposition: form-data; name=\"image\"; filename=\"upload\"\r\n".data(using: .utf8)!)
        data.append("Content-Type: application/octet-stream\r\n\r\n".data(using: .utf8)!)
        data.append(image)
        data.append("\r\n".data(using: .utf8)!)
        data.append("--\(boundary)--\r\n".data(using: .utf8)!)
        request.httpBody = data
        let (responseData, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(AvatarDataDataWrapper.self, from: responseData).data
        default:
            throw pachcaErrorFromResponse(statusCode, responseData)
        }
    }

    public override func markChatRead(id: Int) async throws -> ChatReadPosition {
        var request = URLRequest(url: URL(string: "\(baseURL)/chats/\(id)/read")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ChatReadPositionDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func unarchiveChat(id: Int) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/chats/\(id)/unarchive")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func markChatUnread(id: Int, request body: MarkChatUnreadRequest) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/chats/\(id)/unread")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func deleteChatAvatar(id: Int) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/chats/\(id)/avatar")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }
}

open class MembersService {
    public init() {}

    open func listMembers(id: Int, role: ChatMemberRoleFilter? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> ListMembersResponse {
        throw pachcaNotImplemented("Members.listMembers")
    }

    open func listMembersAll(id: Int, role: ChatMemberRoleFilter? = nil, limit: Int? = nil) async throws -> [User] {
        throw pachcaNotImplemented("Members.listMembersAll")
    }

    open func addTags(id: Int, groupTagIds: [Int]) async throws -> Void {
        throw pachcaNotImplemented("Members.addTags")
    }

    open func addMembers(id: Int, request body: AddMembersRequest) async throws -> Void {
        throw pachcaNotImplemented("Members.addMembers")
    }

    open func updateMemberRole(id: Int, userId: Int, role: ChatMemberRole) async throws -> Void {
        throw pachcaNotImplemented("Members.updateMemberRole")
    }

    open func removeTag(id: Int, tagId: Int) async throws -> Void {
        throw pachcaNotImplemented("Members.removeTag")
    }

    open func leaveChat(id: Int) async throws -> Void {
        throw pachcaNotImplemented("Members.leaveChat")
    }

    open func removeMember(id: Int, userId: Int) async throws -> Void {
        throw pachcaNotImplemented("Members.removeMember")
    }
}

public final class MembersServiceImpl: MembersService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func listMembers(id: Int, role: ChatMemberRoleFilter? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> ListMembersResponse {
        var components = URLComponents(string: "\(baseURL)/chats/\(id)/members")!
        var queryItems: [URLQueryItem] = []
        if let role { queryItems.append(URLQueryItem(name: "role", value: role.rawValue)) }
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListMembersResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listMembersAll(id: Int, role: ChatMemberRoleFilter? = nil, limit: Int? = nil) async throws -> [User] {
        var items: [User] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await listMembers(id: id, role: role, limit: limit, cursor: cursor)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?? true
        }
        return items
    }

    public override func addTags(id: Int, groupTagIds: [Int]) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/chats/\(id)/group_tags")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["group_tag_ids": groupTagIds])
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func addMembers(id: Int, request body: AddMembersRequest) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/chats/\(id)/members")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func updateMemberRole(id: Int, userId: Int, role: ChatMemberRole) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/chats/\(id)/members/\(userId)")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["role": role.rawValue])
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func removeTag(id: Int, tagId: Int) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/chats/\(id)/group_tags/\(tagId)")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func leaveChat(id: Int) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/chats/\(id)/leave")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func removeMember(id: Int, userId: Int) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/chats/\(id)/members/\(userId)")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }
}

open class MessagesService {
    public init() {}

    open func listPinnedMessages(id: Int, limit: Int? = nil, cursor: String? = nil) async throws -> ListPinnedMessagesResponse {
        throw pachcaNotImplemented("Messages.listPinnedMessages")
    }

    open func listPinnedMessagesAll(id: Int, limit: Int? = nil) async throws -> [Message] {
        throw pachcaNotImplemented("Messages.listPinnedMessagesAll")
    }

    open func getMessageHistory(id: Int) async throws -> GetMessageHistoryResponse {
        throw pachcaNotImplemented("Messages.getMessageHistory")
    }

    open func listChatMessages(chatId: Int, sort: MessageSortField? = nil, order: SortOrder? = nil, limit: Int? = nil, cursor: String? = nil, afterMessageId: Int? = nil) async throws -> ListChatMessagesResponse {
        throw pachcaNotImplemented("Messages.listChatMessages")
    }

    open func listChatMessagesAll(chatId: Int, sort: MessageSortField? = nil, order: SortOrder? = nil, limit: Int? = nil, afterMessageId: Int? = nil) async throws -> [Message] {
        throw pachcaNotImplemented("Messages.listChatMessagesAll")
    }

    open func getMessage(id: Int) async throws -> Message {
        throw pachcaNotImplemented("Messages.getMessage")
    }

    open func createMessage(request body: MessageCreateRequest) async throws -> Message {
        throw pachcaNotImplemented("Messages.createMessage")
    }

    open func unfurl(id: Int, request body: LinkPreviewsRequest) async throws -> Void {
        throw pachcaNotImplemented("Messages.unfurl")
    }

    open func pinMessage(id: Int) async throws -> Void {
        throw pachcaNotImplemented("Messages.pinMessage")
    }

    open func updateMessage(id: Int, request body: MessageUpdateRequest) async throws -> Message {
        throw pachcaNotImplemented("Messages.updateMessage")
    }

    open func deleteMessage(id: Int) async throws -> Void {
        throw pachcaNotImplemented("Messages.deleteMessage")
    }

    open func unpinMessage(id: Int) async throws -> Void {
        throw pachcaNotImplemented("Messages.unpinMessage")
    }
}

public final class MessagesServiceImpl: MessagesService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func listPinnedMessages(id: Int, limit: Int? = nil, cursor: String? = nil) async throws -> ListPinnedMessagesResponse {
        var components = URLComponents(string: "\(baseURL)/chats/\(id)/pinned_messages")!
        var queryItems: [URLQueryItem] = []
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListPinnedMessagesResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listPinnedMessagesAll(id: Int, limit: Int? = nil) async throws -> [Message] {
        var items: [Message] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await listPinnedMessages(id: id, limit: limit, cursor: cursor)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?? true
        }
        return items
    }

    public override func getMessageHistory(id: Int) async throws -> GetMessageHistoryResponse {
        var request = URLRequest(url: URL(string: "\(baseURL)/company/messages/\(id)/history")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(GetMessageHistoryResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listChatMessages(chatId: Int, sort: MessageSortField? = nil, order: SortOrder? = nil, limit: Int? = nil, cursor: String? = nil, afterMessageId: Int? = nil) async throws -> ListChatMessagesResponse {
        var components = URLComponents(string: "\(baseURL)/messages")!
        var queryItems: [URLQueryItem] = []
        queryItems.append(URLQueryItem(name: "chat_id", value: String(chatId)))
        if let sort { queryItems.append(URLQueryItem(name: "sort", value: sort.rawValue)) }
        if let order { queryItems.append(URLQueryItem(name: "order", value: order.rawValue)) }
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if let afterMessageId { queryItems.append(URLQueryItem(name: "after_message_id", value: String(afterMessageId))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListChatMessagesResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listChatMessagesAll(chatId: Int, sort: MessageSortField? = nil, order: SortOrder? = nil, limit: Int? = nil, afterMessageId: Int? = nil) async throws -> [Message] {
        var items: [Message] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await listChatMessages(chatId: chatId, sort: sort, order: order, limit: limit, cursor: cursor, afterMessageId: afterMessageId)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?? true
        }
        return items
    }

    public override func getMessage(id: Int) async throws -> Message {
        var request = URLRequest(url: URL(string: "\(baseURL)/messages/\(id)")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(MessageDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func createMessage(request body: MessageCreateRequest) async throws -> Message {
        var request = URLRequest(url: URL(string: "\(baseURL)/messages")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 201:
            return try deserialize(MessageDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func unfurl(id: Int, request body: LinkPreviewsRequest) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/messages/\(id)/link_previews")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func pinMessage(id: Int) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/messages/\(id)/pin")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func updateMessage(id: Int, request body: MessageUpdateRequest) async throws -> Message {
        var request = URLRequest(url: URL(string: "\(baseURL)/messages/\(id)")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(MessageDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func deleteMessage(id: Int) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/messages/\(id)")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func unpinMessage(id: Int) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/messages/\(id)/pin")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }
}

open class CompanyService {
    public init() {}

    open func getCompany() async throws -> Company {
        throw pachcaNotImplemented("Company.getCompany")
    }

    open func getInviteLink() async throws -> InviteLink {
        throw pachcaNotImplemented("Company.getInviteLink")
    }

    open func reissueInviteLink() async throws -> InviteLink {
        throw pachcaNotImplemented("Company.reissueInviteLink")
    }

    open func updateCompany(request body: CompanyUpdateRequest) async throws -> Company {
        throw pachcaNotImplemented("Company.updateCompany")
    }
}

public final class CompanyServiceImpl: CompanyService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func getCompany() async throws -> Company {
        var request = URLRequest(url: URL(string: "\(baseURL)/company")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(CompanyDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func getInviteLink() async throws -> InviteLink {
        var request = URLRequest(url: URL(string: "\(baseURL)/company/invite_link")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(InviteLinkDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func reissueInviteLink() async throws -> InviteLink {
        var request = URLRequest(url: URL(string: "\(baseURL)/company/invite_link")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(InviteLinkDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func updateCompany(request body: CompanyUpdateRequest) async throws -> Company {
        var request = URLRequest(url: URL(string: "\(baseURL)/company")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(CompanyDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }
}

open class CustomPropertiesService {
    public init() {}

    open func listProperties(entityType: SearchEntityType) async throws -> ListPropertiesResponse {
        throw pachcaNotImplemented("Custom Properties.listProperties")
    }
}

public final class CustomPropertiesServiceImpl: CustomPropertiesService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func listProperties(entityType: SearchEntityType) async throws -> ListPropertiesResponse {
        var components = URLComponents(string: "\(baseURL)/custom_properties")!
        var queryItems: [URLQueryItem] = []
        queryItems.append(URLQueryItem(name: "entity_type", value: entityType.rawValue))
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListPropertiesResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }
}

open class FilesService {
    public init() {}

    open func downloadFile(id: Int, target: FileTarget? = nil) async throws -> Data {
        throw pachcaNotImplemented("Files.downloadFile")
    }

    open func uploadFile(directUrl: String, request body: FileUploadRequest) async throws -> Void {
        throw pachcaNotImplemented("Files.uploadFile")
    }

    open func getUploadParams() async throws -> UploadParams {
        throw pachcaNotImplemented("Files.getUploadParams")
    }
}

public final class FilesServiceImpl: FilesService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func downloadFile(id: Int, target: FileTarget? = nil) async throws -> Data {
        var components = URLComponents(string: "\(baseURL)/files/\(id)")!
        var queryItems: [URLQueryItem] = []
        if let target { queryItems.append(URLQueryItem(name: "target", value: target.rawValue)) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func uploadFile(directUrl: String, request body: FileUploadRequest) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(directUrl)")!)
        request.httpMethod = "POST"
        let boundary = UUID().uuidString
        request.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
        var data = Data()
        func appendField(_ name: String, _ value: String) {
            data.append("--\(boundary)\r\n".data(using: .utf8)!)
            data.append("Content-Disposition: form-data; name=\"\(name)\"\r\n\r\n".data(using: .utf8)!)
            data.append("\(value)\r\n".data(using: .utf8)!)
        }
        appendField("Content-Disposition", String(describing: body.ContentDisposition))
        if let v = body.acl { appendField("acl", String(describing: v)) }
        appendField("policy", String(describing: body.policy))
        appendField("x-amz-credential", String(describing: body.xAmzCredential))
        appendField("x-amz-algorithm", String(describing: body.xAmzAlgorithm))
        appendField("x-amz-date", String(describing: body.xAmzDate))
        appendField("x-amz-signature", String(describing: body.xAmzSignature))
        appendField("key", String(describing: body.key))
        if let v = body.bucket { appendField("bucket", String(describing: v)) }
        data.append("--\(boundary)\r\n".data(using: .utf8)!)
        data.append("Content-Disposition: form-data; name=\"file\"; filename=\"upload\"\r\n".data(using: .utf8)!)
        data.append("Content-Type: application/octet-stream\r\n\r\n".data(using: .utf8)!)
        data.append(body.file)
        data.append("\r\n".data(using: .utf8)!)
        data.append("--\(boundary)--\r\n".data(using: .utf8)!)
        request.httpBody = data
        let (responseData, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, responseData)
        }
    }

    public override func getUploadParams() async throws -> UploadParams {
        var request = URLRequest(url: URL(string: "\(baseURL)/uploads")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 201:
            return try deserialize(UploadParams.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }
}

open class DraftsService {
    public init() {}

    open func listDrafts(type: DraftType? = nil, entityType: MessageEntityType? = nil, entityId: Int? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> ListDraftsResponse {
        throw pachcaNotImplemented("Drafts.listDrafts")
    }

    open func listDraftsAll(type: DraftType? = nil, entityType: MessageEntityType? = nil, entityId: Int? = nil, limit: Int? = nil) async throws -> [Draft] {
        throw pachcaNotImplemented("Drafts.listDraftsAll")
    }

    open func getDraft(id: Int) async throws -> Draft {
        throw pachcaNotImplemented("Drafts.getDraft")
    }

    open func createDraft(request body: DraftCreateRequest) async throws -> Draft {
        throw pachcaNotImplemented("Drafts.createDraft")
    }

    open func updateDraft(id: Int, request body: DraftUpdateRequest) async throws -> Draft {
        throw pachcaNotImplemented("Drafts.updateDraft")
    }

    open func deleteDraft(id: Int) async throws -> Void {
        throw pachcaNotImplemented("Drafts.deleteDraft")
    }
}

public final class DraftsServiceImpl: DraftsService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func listDrafts(type: DraftType? = nil, entityType: MessageEntityType? = nil, entityId: Int? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> ListDraftsResponse {
        var components = URLComponents(string: "\(baseURL)/drafts")!
        var queryItems: [URLQueryItem] = []
        if let type { queryItems.append(URLQueryItem(name: "type", value: type.rawValue)) }
        if let entityType { queryItems.append(URLQueryItem(name: "entity_type", value: entityType.rawValue)) }
        if let entityId { queryItems.append(URLQueryItem(name: "entity_id", value: String(entityId))) }
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListDraftsResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listDraftsAll(type: DraftType? = nil, entityType: MessageEntityType? = nil, entityId: Int? = nil, limit: Int? = nil) async throws -> [Draft] {
        var items: [Draft] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await listDrafts(type: type, entityType: entityType, entityId: entityId, limit: limit, cursor: cursor)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?? true
        }
        return items
    }

    public override func getDraft(id: Int) async throws -> Draft {
        var request = URLRequest(url: URL(string: "\(baseURL)/drafts/\(id)")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(DraftDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func createDraft(request body: DraftCreateRequest) async throws -> Draft {
        var request = URLRequest(url: URL(string: "\(baseURL)/drafts")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 201:
            return try deserialize(DraftDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func updateDraft(id: Int, request body: DraftUpdateRequest) async throws -> Draft {
        var request = URLRequest(url: URL(string: "\(baseURL)/drafts/\(id)")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(DraftDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func deleteDraft(id: Int) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/drafts/\(id)")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }
}

open class GroupTagsService {
    public init() {}

    open func listTags(names: [String]? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> ListTagsResponse {
        throw pachcaNotImplemented("Group tags.listTags")
    }

    open func listTagsAll(names: [String]? = nil, limit: Int? = nil) async throws -> [GroupTag] {
        throw pachcaNotImplemented("Group tags.listTagsAll")
    }

    open func getTag(id: Int) async throws -> GroupTag {
        throw pachcaNotImplemented("Group tags.getTag")
    }

    open func getTagUsers(id: Int, limit: Int? = nil, cursor: String? = nil) async throws -> GetTagUsersResponse {
        throw pachcaNotImplemented("Group tags.getTagUsers")
    }

    open func getTagUsersAll(id: Int, limit: Int? = nil) async throws -> [User] {
        throw pachcaNotImplemented("Group tags.getTagUsersAll")
    }

    open func createTag(request body: GroupTagRequest) async throws -> GroupTag {
        throw pachcaNotImplemented("Group tags.createTag")
    }

    open func updateTag(id: Int, request body: GroupTagRequest) async throws -> GroupTag {
        throw pachcaNotImplemented("Group tags.updateTag")
    }

    open func deleteTag(id: Int) async throws -> Void {
        throw pachcaNotImplemented("Group tags.deleteTag")
    }
}

public final class GroupTagsServiceImpl: GroupTagsService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func listTags(names: [String]? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> ListTagsResponse {
        var components = URLComponents(string: "\(baseURL)/group_tags")!
        var queryItems: [URLQueryItem] = []
        if let names { names.forEach { queryItems.append(URLQueryItem(name: "names[]", value: String($0))) } }
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListTagsResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listTagsAll(names: [String]? = nil, limit: Int? = nil) async throws -> [GroupTag] {
        var items: [GroupTag] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await listTags(names: names, limit: limit, cursor: cursor)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?? true
        }
        return items
    }

    public override func getTag(id: Int) async throws -> GroupTag {
        var request = URLRequest(url: URL(string: "\(baseURL)/group_tags/\(id)")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(GroupTagDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func getTagUsers(id: Int, limit: Int? = nil, cursor: String? = nil) async throws -> GetTagUsersResponse {
        var components = URLComponents(string: "\(baseURL)/group_tags/\(id)/users")!
        var queryItems: [URLQueryItem] = []
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(GetTagUsersResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func getTagUsersAll(id: Int, limit: Int? = nil) async throws -> [User] {
        var items: [User] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await getTagUsers(id: id, limit: limit, cursor: cursor)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?? true
        }
        return items
    }

    public override func createTag(request body: GroupTagRequest) async throws -> GroupTag {
        var request = URLRequest(url: URL(string: "\(baseURL)/group_tags")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 201:
            return try deserialize(GroupTagDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func updateTag(id: Int, request body: GroupTagRequest) async throws -> GroupTag {
        var request = URLRequest(url: URL(string: "\(baseURL)/group_tags/\(id)")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(GroupTagDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func deleteTag(id: Int) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/group_tags/\(id)")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }
}

open class ImportantMessagesService {
    public init() {}

    open func listImportantMessages(limit: Int? = nil, cursor: String? = nil) async throws -> ListImportantMessagesResponse {
        throw pachcaNotImplemented("Important messages.listImportantMessages")
    }

    open func listImportantMessagesAll(limit: Int? = nil) async throws -> [Message] {
        throw pachcaNotImplemented("Important messages.listImportantMessagesAll")
    }

    open func addMessageToImportant(messageId: Int) async throws -> Void {
        throw pachcaNotImplemented("Important messages.addMessageToImportant")
    }

    open func removeMessageFromImportant(id: Int) async throws -> Void {
        throw pachcaNotImplemented("Important messages.removeMessageFromImportant")
    }
}

public final class ImportantMessagesServiceImpl: ImportantMessagesService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func listImportantMessages(limit: Int? = nil, cursor: String? = nil) async throws -> ListImportantMessagesResponse {
        var components = URLComponents(string: "\(baseURL)/important_messages")!
        var queryItems: [URLQueryItem] = []
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListImportantMessagesResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listImportantMessagesAll(limit: Int? = nil) async throws -> [Message] {
        var items: [Message] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await listImportantMessages(limit: limit, cursor: cursor)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?? true
        }
        return items
    }

    public override func addMessageToImportant(messageId: Int) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/important_messages")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: ["message_id": messageId])
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func removeMessageFromImportant(id: Int) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/important_messages/\(id)")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }
}

open class ReactionsService {
    public init() {}

    open func listReactions(id: Int, limit: Int? = nil, cursor: String? = nil) async throws -> ListReactionsResponse {
        throw pachcaNotImplemented("Reactions.listReactions")
    }

    open func listReactionsAll(id: Int, limit: Int? = nil) async throws -> [Reaction] {
        throw pachcaNotImplemented("Reactions.listReactionsAll")
    }

    open func addReaction(id: Int, request body: ReactionRequest) async throws -> Reaction {
        throw pachcaNotImplemented("Reactions.addReaction")
    }

    open func removeReaction(id: Int, code: String? = nil, name: String? = nil) async throws -> Void {
        throw pachcaNotImplemented("Reactions.removeReaction")
    }
}

public final class ReactionsServiceImpl: ReactionsService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func listReactions(id: Int, limit: Int? = nil, cursor: String? = nil) async throws -> ListReactionsResponse {
        var components = URLComponents(string: "\(baseURL)/messages/\(id)/reactions")!
        var queryItems: [URLQueryItem] = []
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListReactionsResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listReactionsAll(id: Int, limit: Int? = nil) async throws -> [Reaction] {
        var items: [Reaction] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await listReactions(id: id, limit: limit, cursor: cursor)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?? true
        }
        return items
    }

    public override func addReaction(id: Int, request body: ReactionRequest) async throws -> Reaction {
        var request = URLRequest(url: URL(string: "\(baseURL)/messages/\(id)/reactions")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 201:
            return try deserialize(Reaction.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func removeReaction(id: Int, code: String? = nil, name: String? = nil) async throws -> Void {
        var components = URLComponents(string: "\(baseURL)/messages/\(id)/reactions")!
        var queryItems: [URLQueryItem] = []
        if let code { queryItems.append(URLQueryItem(name: "code", value: String(code))) }
        if let name { queryItems.append(URLQueryItem(name: "name", value: String(name))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }
}

open class ReadMembersService {
    public init() {}

    open func listReadMembers(id: Int, limit: Int? = nil, cursor: String? = nil) async throws -> ListReadMembersResponse {
        throw pachcaNotImplemented("Read members.listReadMembers")
    }

    open func listReadMembersAll(id: Int, limit: Int? = nil) async throws -> [Int] {
        throw pachcaNotImplemented("Read members.listReadMembersAll")
    }
}

public final class ReadMembersServiceImpl: ReadMembersService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func listReadMembers(id: Int, limit: Int? = nil, cursor: String? = nil) async throws -> ListReadMembersResponse {
        var components = URLComponents(string: "\(baseURL)/messages/\(id)/read_member_ids")!
        var queryItems: [URLQueryItem] = []
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListReadMembersResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listReadMembersAll(id: Int, limit: Int? = nil) async throws -> [Int] {
        var items: [Int] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await listReadMembers(id: id, limit: limit, cursor: cursor)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?? true
        }
        return items
    }
}

open class ThreadsService {
    public init() {}

    open func listThreads(lastMessageAtAfter: String? = nil, lastMessageAtBefore: String? = nil, unread: Bool? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> ListThreadsResponse {
        throw pachcaNotImplemented("Threads.listThreads")
    }

    open func listThreadsAll(lastMessageAtAfter: String? = nil, lastMessageAtBefore: String? = nil, unread: Bool? = nil, limit: Int? = nil) async throws -> [Thread] {
        throw pachcaNotImplemented("Threads.listThreadsAll")
    }

    open func getThread(id: Int) async throws -> Thread {
        throw pachcaNotImplemented("Threads.getThread")
    }

    open func createThread(id: Int) async throws -> Thread {
        throw pachcaNotImplemented("Threads.createThread")
    }

    open func createStandaloneThread() async throws -> Thread {
        throw pachcaNotImplemented("Threads.createStandaloneThread")
    }
}

public final class ThreadsServiceImpl: ThreadsService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func listThreads(lastMessageAtAfter: String? = nil, lastMessageAtBefore: String? = nil, unread: Bool? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> ListThreadsResponse {
        var components = URLComponents(string: "\(baseURL)/threads")!
        var queryItems: [URLQueryItem] = []
        if let lastMessageAtAfter { queryItems.append(URLQueryItem(name: "last_message_at_after", value: String(lastMessageAtAfter))) }
        if let lastMessageAtBefore { queryItems.append(URLQueryItem(name: "last_message_at_before", value: String(lastMessageAtBefore))) }
        if let unread { queryItems.append(URLQueryItem(name: "unread", value: String(unread))) }
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListThreadsResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listThreadsAll(lastMessageAtAfter: String? = nil, lastMessageAtBefore: String? = nil, unread: Bool? = nil, limit: Int? = nil) async throws -> [Thread] {
        var items: [Thread] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await listThreads(lastMessageAtAfter: lastMessageAtAfter, lastMessageAtBefore: lastMessageAtBefore, unread: unread, limit: limit, cursor: cursor)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?? true
        }
        return items
    }

    public override func getThread(id: Int) async throws -> Thread {
        var request = URLRequest(url: URL(string: "\(baseURL)/threads/\(id)")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ThreadDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func createThread(id: Int) async throws -> Thread {
        var request = URLRequest(url: URL(string: "\(baseURL)/messages/\(id)/thread")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 201:
            return try deserialize(ThreadDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func createStandaloneThread() async throws -> Thread {
        var request = URLRequest(url: URL(string: "\(baseURL)/threads")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 201:
            return try deserialize(ThreadDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }
}

open class OAuthService {
    public init() {}

    open func getTokenInfo() async throws -> AccessTokenInfo {
        throw pachcaNotImplemented("OAuth.getTokenInfo")
    }

    open func revokeToken(request body: OAuthRevokeRequest) async throws -> Void {
        throw pachcaNotImplemented("OAuth.revokeToken")
    }

    open func exchangeToken(request body: OAuthTokenRequest) async throws -> OAuthToken {
        throw pachcaNotImplemented("OAuth.exchangeToken")
    }
}

public final class OAuthServiceImpl: OAuthService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func getTokenInfo() async throws -> AccessTokenInfo {
        var request = URLRequest(url: URL(string: "\(baseURL)/oauth/token/info")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(AccessTokenInfoDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func revokeToken(request body: OAuthRevokeRequest) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/oauth/revoke")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        request.httpBody = try pachcaFormBody(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func exchangeToken(request body: OAuthTokenRequest) async throws -> OAuthToken {
        var request = URLRequest(url: URL(string: "\(baseURL)/oauth/token")!)
        request.httpMethod = "POST"
        request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        request.httpBody = try pachcaFormBody(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(OAuthToken.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }
}

open class ProfileService {
    public init() {}

    open func getProfile() async throws -> User {
        throw pachcaNotImplemented("Profile.getProfile")
    }

    open func getStatus() async throws -> UserStatus {
        throw pachcaNotImplemented("Profile.getStatus")
    }

    open func updateProfile(request body: ProfileUpdateRequest) async throws -> User {
        throw pachcaNotImplemented("Profile.updateProfile")
    }

    open func updateProfileAvatar(image: Data) async throws -> AvatarData {
        throw pachcaNotImplemented("Profile.updateProfileAvatar")
    }

    open func updateStatus(request body: StatusUpdateRequest) async throws -> UserStatus {
        throw pachcaNotImplemented("Profile.updateStatus")
    }

    open func deleteProfileAvatar() async throws -> Void {
        throw pachcaNotImplemented("Profile.deleteProfileAvatar")
    }

    open func deleteStatus() async throws -> Void {
        throw pachcaNotImplemented("Profile.deleteStatus")
    }

    open func getTokenInfo() async throws -> AccessTokenInfo {
        throw pachcaNotImplemented("Profile.getTokenInfo")
    }
}

public final class ProfileServiceImpl: ProfileService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func getProfile() async throws -> User {
        var request = URLRequest(url: URL(string: "\(baseURL)/profile")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(UserDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func getStatus() async throws -> UserStatus {
        var request = URLRequest(url: URL(string: "\(baseURL)/profile/status")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(UserStatusDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func updateProfile(request body: ProfileUpdateRequest) async throws -> User {
        var request = URLRequest(url: URL(string: "\(baseURL)/profile")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(UserDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func updateProfileAvatar(image: Data) async throws -> AvatarData {
        var request = URLRequest(url: URL(string: "\(baseURL)/profile/avatar")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let boundary = UUID().uuidString
        request.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
        var data = Data()
        func appendField(_ name: String, _ value: String) {
            data.append("--\(boundary)\r\n".data(using: .utf8)!)
            data.append("Content-Disposition: form-data; name=\"\(name)\"\r\n\r\n".data(using: .utf8)!)
            data.append("\(value)\r\n".data(using: .utf8)!)
        }
        data.append("--\(boundary)\r\n".data(using: .utf8)!)
        data.append("Content-Disposition: form-data; name=\"image\"; filename=\"upload\"\r\n".data(using: .utf8)!)
        data.append("Content-Type: application/octet-stream\r\n\r\n".data(using: .utf8)!)
        data.append(image)
        data.append("\r\n".data(using: .utf8)!)
        data.append("--\(boundary)--\r\n".data(using: .utf8)!)
        request.httpBody = data
        let (responseData, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(AvatarDataDataWrapper.self, from: responseData).data
        default:
            throw pachcaErrorFromResponse(statusCode, responseData)
        }
    }

    public override func updateStatus(request body: StatusUpdateRequest) async throws -> UserStatus {
        var request = URLRequest(url: URL(string: "\(baseURL)/profile/status")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(UserStatusDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func deleteProfileAvatar() async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/profile/avatar")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func deleteStatus() async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/profile/status")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func getTokenInfo() async throws -> AccessTokenInfo {
        var request = URLRequest(url: URL(string: "\(baseURL)/oauth/token/info")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(AccessTokenInfoDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }
}

open class SearchService {
    public init() {}

    open func searchChats(query: String? = nil, limit: Int? = nil, cursor: String? = nil, order: SortOrder? = nil, createdFrom: String? = nil, createdTo: String? = nil, active: Bool? = nil, chatSubtype: ChatSubtype? = nil, personal: Bool? = nil) async throws -> SearchChatsResponse {
        throw pachcaNotImplemented("Search.searchChats")
    }

    open func searchChatsAll(query: String? = nil, limit: Int? = nil, order: SortOrder? = nil, createdFrom: String? = nil, createdTo: String? = nil, active: Bool? = nil, chatSubtype: ChatSubtype? = nil, personal: Bool? = nil) async throws -> [Chat] {
        throw pachcaNotImplemented("Search.searchChatsAll")
    }

    open func searchMessages(query: String? = nil, limit: Int? = nil, cursor: String? = nil, order: SortOrder? = nil, sort: MessageSearchSort? = nil, createdFrom: String? = nil, createdTo: String? = nil, chatIds: [Int]? = nil, userIds: [Int]? = nil, active: Bool? = nil) async throws -> SearchMessagesResponse {
        throw pachcaNotImplemented("Search.searchMessages")
    }

    open func searchMessagesAll(query: String? = nil, limit: Int? = nil, order: SortOrder? = nil, sort: MessageSearchSort? = nil, createdFrom: String? = nil, createdTo: String? = nil, chatIds: [Int]? = nil, userIds: [Int]? = nil, active: Bool? = nil) async throws -> [Message] {
        throw pachcaNotImplemented("Search.searchMessagesAll")
    }

    open func searchUsers(query: String? = nil, limit: Int? = nil, cursor: String? = nil, sort: SearchSortOrder? = nil, order: SortOrder? = nil, createdFrom: String? = nil, createdTo: String? = nil, companyRoles: [UserRole]? = nil) async throws -> SearchUsersResponse {
        throw pachcaNotImplemented("Search.searchUsers")
    }

    open func searchUsersAll(query: String? = nil, limit: Int? = nil, sort: SearchSortOrder? = nil, order: SortOrder? = nil, createdFrom: String? = nil, createdTo: String? = nil, companyRoles: [UserRole]? = nil) async throws -> [User] {
        throw pachcaNotImplemented("Search.searchUsersAll")
    }
}

public final class SearchServiceImpl: SearchService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func searchChats(query: String? = nil, limit: Int? = nil, cursor: String? = nil, order: SortOrder? = nil, createdFrom: String? = nil, createdTo: String? = nil, active: Bool? = nil, chatSubtype: ChatSubtype? = nil, personal: Bool? = nil) async throws -> SearchChatsResponse {
        var components = URLComponents(string: "\(baseURL)/search/chats")!
        var queryItems: [URLQueryItem] = []
        if let query { queryItems.append(URLQueryItem(name: "query", value: String(query))) }
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if let order { queryItems.append(URLQueryItem(name: "order", value: order.rawValue)) }
        if let createdFrom { queryItems.append(URLQueryItem(name: "created_from", value: String(createdFrom))) }
        if let createdTo { queryItems.append(URLQueryItem(name: "created_to", value: String(createdTo))) }
        if let active { queryItems.append(URLQueryItem(name: "active", value: String(active))) }
        if let chatSubtype { queryItems.append(URLQueryItem(name: "chat_subtype", value: chatSubtype.rawValue)) }
        if let personal { queryItems.append(URLQueryItem(name: "personal", value: String(personal))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(SearchChatsResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func searchChatsAll(query: String? = nil, limit: Int? = nil, order: SortOrder? = nil, createdFrom: String? = nil, createdTo: String? = nil, active: Bool? = nil, chatSubtype: ChatSubtype? = nil, personal: Bool? = nil) async throws -> [Chat] {
        var items: [Chat] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await searchChats(query: query, limit: limit, cursor: cursor, order: order, createdFrom: createdFrom, createdTo: createdTo, active: active, chatSubtype: chatSubtype, personal: personal)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext
        }
        return items
    }

    public override func searchMessages(query: String? = nil, limit: Int? = nil, cursor: String? = nil, order: SortOrder? = nil, sort: MessageSearchSort? = nil, createdFrom: String? = nil, createdTo: String? = nil, chatIds: [Int]? = nil, userIds: [Int]? = nil, active: Bool? = nil) async throws -> SearchMessagesResponse {
        var components = URLComponents(string: "\(baseURL)/search/messages")!
        var queryItems: [URLQueryItem] = []
        if let query { queryItems.append(URLQueryItem(name: "query", value: String(query))) }
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if let order { queryItems.append(URLQueryItem(name: "order", value: order.rawValue)) }
        if let sort { queryItems.append(URLQueryItem(name: "sort", value: sort.rawValue)) }
        if let createdFrom { queryItems.append(URLQueryItem(name: "created_from", value: String(createdFrom))) }
        if let createdTo { queryItems.append(URLQueryItem(name: "created_to", value: String(createdTo))) }
        if let chatIds { chatIds.forEach { queryItems.append(URLQueryItem(name: "chat_ids[]", value: String($0))) } }
        if let userIds { userIds.forEach { queryItems.append(URLQueryItem(name: "user_ids[]", value: String($0))) } }
        if let active { queryItems.append(URLQueryItem(name: "active", value: String(active))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(SearchMessagesResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func searchMessagesAll(query: String? = nil, limit: Int? = nil, order: SortOrder? = nil, sort: MessageSearchSort? = nil, createdFrom: String? = nil, createdTo: String? = nil, chatIds: [Int]? = nil, userIds: [Int]? = nil, active: Bool? = nil) async throws -> [Message] {
        var items: [Message] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await searchMessages(query: query, limit: limit, cursor: cursor, order: order, sort: sort, createdFrom: createdFrom, createdTo: createdTo, chatIds: chatIds, userIds: userIds, active: active)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext
        }
        return items
    }

    public override func searchUsers(query: String? = nil, limit: Int? = nil, cursor: String? = nil, sort: SearchSortOrder? = nil, order: SortOrder? = nil, createdFrom: String? = nil, createdTo: String? = nil, companyRoles: [UserRole]? = nil) async throws -> SearchUsersResponse {
        var components = URLComponents(string: "\(baseURL)/search/users")!
        var queryItems: [URLQueryItem] = []
        if let query { queryItems.append(URLQueryItem(name: "query", value: String(query))) }
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if let sort { queryItems.append(URLQueryItem(name: "sort", value: sort.rawValue)) }
        if let order { queryItems.append(URLQueryItem(name: "order", value: order.rawValue)) }
        if let createdFrom { queryItems.append(URLQueryItem(name: "created_from", value: String(createdFrom))) }
        if let createdTo { queryItems.append(URLQueryItem(name: "created_to", value: String(createdTo))) }
        if let companyRoles { companyRoles.forEach { queryItems.append(URLQueryItem(name: "company_roles[]", value: $0.rawValue)) } }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(SearchUsersResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func searchUsersAll(query: String? = nil, limit: Int? = nil, sort: SearchSortOrder? = nil, order: SortOrder? = nil, createdFrom: String? = nil, createdTo: String? = nil, companyRoles: [UserRole]? = nil) async throws -> [User] {
        var items: [User] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await searchUsers(query: query, limit: limit, cursor: cursor, sort: sort, order: order, createdFrom: createdFrom, createdTo: createdTo, companyRoles: companyRoles)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext
        }
        return items
    }
}

open class TasksService {
    public init() {}

    open func listTasks(status: TaskStatus? = nil, chatIds: [Int]? = nil, performerIds: [Int]? = nil, authorId: Int? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> ListTasksResponse {
        throw pachcaNotImplemented("Tasks.listTasks")
    }

    open func listTasksAll(status: TaskStatus? = nil, chatIds: [Int]? = nil, performerIds: [Int]? = nil, authorId: Int? = nil, limit: Int? = nil) async throws -> [Task] {
        throw pachcaNotImplemented("Tasks.listTasksAll")
    }

    open func getTask(id: Int) async throws -> Task {
        throw pachcaNotImplemented("Tasks.getTask")
    }

    open func createTask(request body: TaskCreateRequest) async throws -> Task {
        throw pachcaNotImplemented("Tasks.createTask")
    }

    open func updateTask(id: Int, request body: TaskUpdateRequest) async throws -> Task {
        throw pachcaNotImplemented("Tasks.updateTask")
    }

    open func deleteTask(id: Int) async throws -> Void {
        throw pachcaNotImplemented("Tasks.deleteTask")
    }
}

public final class TasksServiceImpl: TasksService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func listTasks(status: TaskStatus? = nil, chatIds: [Int]? = nil, performerIds: [Int]? = nil, authorId: Int? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> ListTasksResponse {
        var components = URLComponents(string: "\(baseURL)/tasks")!
        var queryItems: [URLQueryItem] = []
        if let status { queryItems.append(URLQueryItem(name: "status", value: status.rawValue)) }
        if let chatIds { chatIds.forEach { queryItems.append(URLQueryItem(name: "chat_ids[]", value: String($0))) } }
        if let performerIds { performerIds.forEach { queryItems.append(URLQueryItem(name: "performer_ids[]", value: String($0))) } }
        if let authorId { queryItems.append(URLQueryItem(name: "author_id", value: String(authorId))) }
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListTasksResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listTasksAll(status: TaskStatus? = nil, chatIds: [Int]? = nil, performerIds: [Int]? = nil, authorId: Int? = nil, limit: Int? = nil) async throws -> [Task] {
        var items: [Task] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await listTasks(status: status, chatIds: chatIds, performerIds: performerIds, authorId: authorId, limit: limit, cursor: cursor)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?? true
        }
        return items
    }

    public override func getTask(id: Int) async throws -> Task {
        var request = URLRequest(url: URL(string: "\(baseURL)/tasks/\(id)")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(TaskDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func createTask(request body: TaskCreateRequest) async throws -> Task {
        var request = URLRequest(url: URL(string: "\(baseURL)/tasks")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 201:
            return try deserialize(TaskDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func updateTask(id: Int, request body: TaskUpdateRequest) async throws -> Task {
        var request = URLRequest(url: URL(string: "\(baseURL)/tasks/\(id)")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(TaskDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func deleteTask(id: Int) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/tasks/\(id)")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }
}

open class UsersService {
    public init() {}

    open func listUsers(query: String? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> ListUsersResponse {
        throw pachcaNotImplemented("Users.listUsers")
    }

    open func listUsersAll(query: String? = nil, limit: Int? = nil) async throws -> [User] {
        throw pachcaNotImplemented("Users.listUsersAll")
    }

    open func getUser(id: Int) async throws -> User {
        throw pachcaNotImplemented("Users.getUser")
    }

    open func getUserStatus(userId: Int) async throws -> UserStatus {
        throw pachcaNotImplemented("Users.getUserStatus")
    }

    open func createUser(request body: UserCreateRequest) async throws -> User {
        throw pachcaNotImplemented("Users.createUser")
    }

    open func updateUser(id: Int, request body: UserUpdateRequest) async throws -> User {
        throw pachcaNotImplemented("Users.updateUser")
    }

    open func updateUserAvatar(userId: Int, image: Data) async throws -> AvatarData {
        throw pachcaNotImplemented("Users.updateUserAvatar")
    }

    open func updateUserStatus(userId: Int, request body: StatusUpdateRequest) async throws -> UserStatus {
        throw pachcaNotImplemented("Users.updateUserStatus")
    }

    open func deleteUser(id: Int) async throws -> Void {
        throw pachcaNotImplemented("Users.deleteUser")
    }

    open func deleteUserAvatar(userId: Int) async throws -> Void {
        throw pachcaNotImplemented("Users.deleteUserAvatar")
    }

    open func deleteUserStatus(userId: Int) async throws -> Void {
        throw pachcaNotImplemented("Users.deleteUserStatus")
    }
}

public final class UsersServiceImpl: UsersService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func listUsers(query: String? = nil, limit: Int? = nil, cursor: String? = nil) async throws -> ListUsersResponse {
        var components = URLComponents(string: "\(baseURL)/users")!
        var queryItems: [URLQueryItem] = []
        if let query { queryItems.append(URLQueryItem(name: "query", value: String(query))) }
        if let limit { queryItems.append(URLQueryItem(name: "limit", value: String(limit))) }
        if let cursor { queryItems.append(URLQueryItem(name: "cursor", value: String(cursor))) }
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListUsersResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func listUsersAll(query: String? = nil, limit: Int? = nil) async throws -> [User] {
        var items: [User] = []
        var cursor: String? = nil
        var hasNext = true
        while hasNext {
            let response = try await listUsers(query: query, limit: limit, cursor: cursor)
            items.append(contentsOf: response.data)
            if response.data.isEmpty { break }
            cursor = response.meta.paginate.nextPage
            hasNext = response.meta.paginate.hasNext ?? true
        }
        return items
    }

    public override func getUser(id: Int) async throws -> User {
        var request = URLRequest(url: URL(string: "\(baseURL)/users/\(id)")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(UserDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func getUserStatus(userId: Int) async throws -> UserStatus {
        var request = URLRequest(url: URL(string: "\(baseURL)/users/\(userId)/status")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(UserStatusDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func createUser(request body: UserCreateRequest) async throws -> User {
        var request = URLRequest(url: URL(string: "\(baseURL)/users")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 201:
            return try deserialize(UserDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func updateUser(id: Int, request body: UserUpdateRequest) async throws -> User {
        var request = URLRequest(url: URL(string: "\(baseURL)/users/\(id)")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(UserDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func updateUserAvatar(userId: Int, image: Data) async throws -> AvatarData {
        var request = URLRequest(url: URL(string: "\(baseURL)/users/\(userId)/avatar")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let boundary = UUID().uuidString
        request.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
        var data = Data()
        func appendField(_ name: String, _ value: String) {
            data.append("--\(boundary)\r\n".data(using: .utf8)!)
            data.append("Content-Disposition: form-data; name=\"\(name)\"\r\n\r\n".data(using: .utf8)!)
            data.append("\(value)\r\n".data(using: .utf8)!)
        }
        data.append("--\(boundary)\r\n".data(using: .utf8)!)
        data.append("Content-Disposition: form-data; name=\"image\"; filename=\"upload\"\r\n".data(using: .utf8)!)
        data.append("Content-Type: application/octet-stream\r\n\r\n".data(using: .utf8)!)
        data.append(image)
        data.append("\r\n".data(using: .utf8)!)
        data.append("--\(boundary)--\r\n".data(using: .utf8)!)
        request.httpBody = data
        let (responseData, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(AvatarDataDataWrapper.self, from: responseData).data
        default:
            throw pachcaErrorFromResponse(statusCode, responseData)
        }
    }

    public override func updateUserStatus(userId: Int, request body: StatusUpdateRequest) async throws -> UserStatus {
        var request = URLRequest(url: URL(string: "\(baseURL)/users/\(userId)/status")!)
        request.httpMethod = "PUT"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(UserStatusDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func deleteUser(id: Int) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/users/\(id)")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func deleteUserAvatar(userId: Int) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/users/\(userId)/avatar")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func deleteUserStatus(userId: Int) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/users/\(userId)/status")!)
        request.httpMethod = "DELETE"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }
}

open class ViewsService {
    public init() {}

    open func submitViewResponse(viewId: String, request body: SubmitViewResponseRequest) async throws -> SubmitViewResponseResult {
        throw pachcaNotImplemented("Views.submitViewResponse")
    }

    open func openView(request body: OpenViewRequest) async throws -> OpenViewResult {
        throw pachcaNotImplemented("Views.openView")
    }
}

public final class ViewsServiceImpl: ViewsService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func submitViewResponse(viewId: String, request body: SubmitViewResponseRequest) async throws -> SubmitViewResponseResult {
        var request = URLRequest(url: URL(string: "\(baseURL)/views/\(viewId)/submit_response")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(SubmitViewResponseResult.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func openView(request body: OpenViewRequest) async throws -> OpenViewResult {
        var request = URLRequest(url: URL(string: "\(baseURL)/views/open")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 201:
            return try deserialize(OpenViewResult.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }
}

open class CommonService {
    public init() {}

    open func getUploadParams() async throws -> UploadParams {
        throw pachcaNotImplemented("Common.getUploadParams")
    }

    open func uploadFile(directUrl: String, request body: FileUploadRequest) async throws -> Void {
        throw pachcaNotImplemented("Common.uploadFile")
    }

    open func listProperties(entityType: SearchEntityType) async throws -> ListPropertiesResponse {
        throw pachcaNotImplemented("Common.listProperties")
    }

    open func requestExport(request body: ExportRequest) async throws -> ChatExport {
        throw pachcaNotImplemented("Common.requestExport")
    }

    open func downloadExport(id: Int) async throws -> String {
        throw pachcaNotImplemented("Common.downloadExport")
    }
}

public final class CommonServiceImpl: CommonService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func getUploadParams() async throws -> UploadParams {
        var request = URLRequest(url: URL(string: "\(baseURL)/uploads")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 201:
            return try deserialize(UploadParams.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func uploadFile(directUrl: String, request body: FileUploadRequest) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(directUrl)")!)
        request.httpMethod = "POST"
        let boundary = UUID().uuidString
        request.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
        var data = Data()
        func appendField(_ name: String, _ value: String) {
            data.append("--\(boundary)\r\n".data(using: .utf8)!)
            data.append("Content-Disposition: form-data; name=\"\(name)\"\r\n\r\n".data(using: .utf8)!)
            data.append("\(value)\r\n".data(using: .utf8)!)
        }
        appendField("Content-Disposition", String(describing: body.ContentDisposition))
        if let v = body.acl { appendField("acl", String(describing: v)) }
        appendField("policy", String(describing: body.policy))
        appendField("x-amz-credential", String(describing: body.xAmzCredential))
        appendField("x-amz-algorithm", String(describing: body.xAmzAlgorithm))
        appendField("x-amz-date", String(describing: body.xAmzDate))
        appendField("x-amz-signature", String(describing: body.xAmzSignature))
        appendField("key", String(describing: body.key))
        if let v = body.bucket { appendField("bucket", String(describing: v)) }
        data.append("--\(boundary)\r\n".data(using: .utf8)!)
        data.append("Content-Disposition: form-data; name=\"file\"; filename=\"upload\"\r\n".data(using: .utf8)!)
        data.append("Content-Type: application/octet-stream\r\n\r\n".data(using: .utf8)!)
        data.append(body.file)
        data.append("\r\n".data(using: .utf8)!)
        data.append("--\(boundary)--\r\n".data(using: .utf8)!)
        request.httpBody = data
        let (responseData, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, responseData)
        }
    }

    public override func listProperties(entityType: SearchEntityType) async throws -> ListPropertiesResponse {
        var components = URLComponents(string: "\(baseURL)/custom_properties")!
        var queryItems: [URLQueryItem] = []
        queryItems.append(URLQueryItem(name: "entity_type", value: entityType.rawValue))
        if !queryItems.isEmpty { components.queryItems = queryItems }
        var request = URLRequest(url: components.url!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 200:
            return try deserialize(ListPropertiesResponse.self, from: data)
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func requestExport(request body: ExportRequest) async throws -> ChatExport {
        var request = URLRequest(url: URL(string: "\(baseURL)/chats/exports")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("return=representation", forHTTPHeaderField: "Prefer")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 202:
            return try deserialize(ChatExportDataWrapper.self, from: data).data
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }

    public override func downloadExport(id: Int) async throws -> String {
        var request = URLRequest(url: URL(string: "\(baseURL)/chats/exports/\(id)")!)
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        let delegate = RedirectPreventer()
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request, delegate: delegate)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 302:
            guard let location = (urlResponse as? HTTPURLResponse)?.value(forHTTPHeaderField: "Location") else {
                throw URLError(.badServerResponse)
            }
            return location
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }
}

open class LinkPreviewsService {
    public init() {}

    open func createLinkPreviews(id: Int, request body: LinkPreviewsRequest) async throws -> Void {
        throw pachcaNotImplemented("Link Previews.createLinkPreviews")
    }
}

public final class LinkPreviewsServiceImpl: LinkPreviewsService {
    let baseURL: String
    let headers: [String: String]
    let session: URLSession

    init(baseURL: String, headers: [String: String], session: URLSession = .shared) {
        self.baseURL = baseURL
        self.headers = headers
        self.session = session
        super.init()
    }

    public override func createLinkPreviews(id: Int, request body: LinkPreviewsRequest) async throws -> Void {
        var request = URLRequest(url: URL(string: "\(baseURL)/messages/\(id)/link_previews")!)
        request.httpMethod = "POST"
        headers.forEach { request.setValue($1, forHTTPHeaderField: $0) }
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try serialize(body)
        let (data, urlResponse) = try await dataWithRetry(session: session, for: request)
        let statusCode = (urlResponse as! HTTPURLResponse).statusCode
        switch statusCode {
        case 204:
            return
        default:
            throw pachcaErrorFromResponse(statusCode, data)
        }
    }
}

private final class RedirectPreventer: NSObject, URLSessionTaskDelegate {
    func urlSession(
        _ session: URLSession,
        task: URLSessionTask,
        willPerformHTTPRedirection response: HTTPURLResponse,
        newRequest request: URLRequest,
        completionHandler: @escaping (URLRequest?) -> Void
    ) {
        completionHandler(nil)
    }
}

public let pachcaAPIURL = "https://api.pachca.com/api/shared/v1"

public struct PachcaClient {
    public let appFunctions: AppFunctionsService
    public let apps: AppsService
    public let bots: BotsService
    public let chats: ChatsService
    public let common: CommonService
    public let company: CompanyService
    public let customProperties: CustomPropertiesService
    public let drafts: DraftsService
    public let files: FilesService
    public let groupTags: GroupTagsService
    public let importantMessages: ImportantMessagesService
    public let linkPreviews: LinkPreviewsService
    public let members: MembersService
    public let messages: MessagesService
    public let oauth: OAuthService
    public let profile: ProfileService
    public let reactions: ReactionsService
    public let readMembers: ReadMembersService
    public let search: SearchService
    public let security: SecurityService
    public let tasks: TasksService
    public let threads: ThreadsService
    public let users: UsersService
    public let views: ViewsService

    private init(appFunctions: AppFunctionsService, apps: AppsService, bots: BotsService, chats: ChatsService, common: CommonService, company: CompanyService, customProperties: CustomPropertiesService, drafts: DraftsService, files: FilesService, groupTags: GroupTagsService, importantMessages: ImportantMessagesService, linkPreviews: LinkPreviewsService, members: MembersService, messages: MessagesService, oauth: OAuthService, profile: ProfileService, reactions: ReactionsService, readMembers: ReadMembersService, search: SearchService, security: SecurityService, tasks: TasksService, threads: ThreadsService, users: UsersService, views: ViewsService) {
        self.appFunctions = appFunctions
        self.apps = apps
        self.bots = bots
        self.chats = chats
        self.common = common
        self.company = company
        self.customProperties = customProperties
        self.drafts = drafts
        self.files = files
        self.groupTags = groupTags
        self.importantMessages = importantMessages
        self.linkPreviews = linkPreviews
        self.members = members
        self.messages = messages
        self.oauth = oauth
        self.profile = profile
        self.reactions = reactions
        self.readMembers = readMembers
        self.search = search
        self.security = security
        self.tasks = tasks
        self.threads = threads
        self.users = users
        self.views = views
    }

    public init(token: String, baseURL: String = pachcaAPIURL, appFunctions: AppFunctionsService? = nil, apps: AppsService? = nil, bots: BotsService? = nil, chats: ChatsService? = nil, common: CommonService? = nil, company: CompanyService? = nil, customProperties: CustomPropertiesService? = nil, drafts: DraftsService? = nil, files: FilesService? = nil, groupTags: GroupTagsService? = nil, importantMessages: ImportantMessagesService? = nil, linkPreviews: LinkPreviewsService? = nil, members: MembersService? = nil, messages: MessagesService? = nil, oauth: OAuthService? = nil, profile: ProfileService? = nil, reactions: ReactionsService? = nil, readMembers: ReadMembersService? = nil, search: SearchService? = nil, security: SecurityService? = nil, tasks: TasksService? = nil, threads: ThreadsService? = nil, users: UsersService? = nil, views: ViewsService? = nil) {
        let headers = ["Authorization": "Bearer \(token)"]
        self.init(
            appFunctions: appFunctions ?? AppFunctionsServiceImpl(baseURL: baseURL, headers: headers),
            apps: apps ?? AppsServiceImpl(baseURL: baseURL, headers: headers),
            bots: bots ?? BotsServiceImpl(baseURL: baseURL, headers: headers),
            chats: chats ?? ChatsServiceImpl(baseURL: baseURL, headers: headers),
            common: common ?? CommonServiceImpl(baseURL: baseURL, headers: headers),
            company: company ?? CompanyServiceImpl(baseURL: baseURL, headers: headers),
            customProperties: customProperties ?? CustomPropertiesServiceImpl(baseURL: baseURL, headers: headers),
            drafts: drafts ?? DraftsServiceImpl(baseURL: baseURL, headers: headers),
            files: files ?? FilesServiceImpl(baseURL: baseURL, headers: headers),
            groupTags: groupTags ?? GroupTagsServiceImpl(baseURL: baseURL, headers: headers),
            importantMessages: importantMessages ?? ImportantMessagesServiceImpl(baseURL: baseURL, headers: headers),
            linkPreviews: linkPreviews ?? LinkPreviewsServiceImpl(baseURL: baseURL, headers: headers),
            members: members ?? MembersServiceImpl(baseURL: baseURL, headers: headers),
            messages: messages ?? MessagesServiceImpl(baseURL: baseURL, headers: headers),
            oauth: oauth ?? OAuthServiceImpl(baseURL: baseURL, headers: headers),
            profile: profile ?? ProfileServiceImpl(baseURL: baseURL, headers: headers),
            reactions: reactions ?? ReactionsServiceImpl(baseURL: baseURL, headers: headers),
            readMembers: readMembers ?? ReadMembersServiceImpl(baseURL: baseURL, headers: headers),
            search: search ?? SearchServiceImpl(baseURL: baseURL, headers: headers),
            security: security ?? SecurityServiceImpl(baseURL: baseURL, headers: headers),
            tasks: tasks ?? TasksServiceImpl(baseURL: baseURL, headers: headers),
            threads: threads ?? ThreadsServiceImpl(baseURL: baseURL, headers: headers),
            users: users ?? UsersServiceImpl(baseURL: baseURL, headers: headers),
            views: views ?? ViewsServiceImpl(baseURL: baseURL, headers: headers)
        )
    }

    public init(baseURL: String = pachcaAPIURL, headers: [String: String], session: URLSession = .shared, appFunctions: AppFunctionsService? = nil, apps: AppsService? = nil, bots: BotsService? = nil, chats: ChatsService? = nil, common: CommonService? = nil, company: CompanyService? = nil, customProperties: CustomPropertiesService? = nil, drafts: DraftsService? = nil, files: FilesService? = nil, groupTags: GroupTagsService? = nil, importantMessages: ImportantMessagesService? = nil, linkPreviews: LinkPreviewsService? = nil, members: MembersService? = nil, messages: MessagesService? = nil, oauth: OAuthService? = nil, profile: ProfileService? = nil, reactions: ReactionsService? = nil, readMembers: ReadMembersService? = nil, search: SearchService? = nil, security: SecurityService? = nil, tasks: TasksService? = nil, threads: ThreadsService? = nil, users: UsersService? = nil, views: ViewsService? = nil) {
        self.init(
            appFunctions: appFunctions ?? AppFunctionsServiceImpl(baseURL: baseURL, headers: headers, session: session),
            apps: apps ?? AppsServiceImpl(baseURL: baseURL, headers: headers, session: session),
            bots: bots ?? BotsServiceImpl(baseURL: baseURL, headers: headers, session: session),
            chats: chats ?? ChatsServiceImpl(baseURL: baseURL, headers: headers, session: session),
            common: common ?? CommonServiceImpl(baseURL: baseURL, headers: headers, session: session),
            company: company ?? CompanyServiceImpl(baseURL: baseURL, headers: headers, session: session),
            customProperties: customProperties ?? CustomPropertiesServiceImpl(baseURL: baseURL, headers: headers, session: session),
            drafts: drafts ?? DraftsServiceImpl(baseURL: baseURL, headers: headers, session: session),
            files: files ?? FilesServiceImpl(baseURL: baseURL, headers: headers, session: session),
            groupTags: groupTags ?? GroupTagsServiceImpl(baseURL: baseURL, headers: headers, session: session),
            importantMessages: importantMessages ?? ImportantMessagesServiceImpl(baseURL: baseURL, headers: headers, session: session),
            linkPreviews: linkPreviews ?? LinkPreviewsServiceImpl(baseURL: baseURL, headers: headers, session: session),
            members: members ?? MembersServiceImpl(baseURL: baseURL, headers: headers, session: session),
            messages: messages ?? MessagesServiceImpl(baseURL: baseURL, headers: headers, session: session),
            oauth: oauth ?? OAuthServiceImpl(baseURL: baseURL, headers: headers, session: session),
            profile: profile ?? ProfileServiceImpl(baseURL: baseURL, headers: headers, session: session),
            reactions: reactions ?? ReactionsServiceImpl(baseURL: baseURL, headers: headers, session: session),
            readMembers: readMembers ?? ReadMembersServiceImpl(baseURL: baseURL, headers: headers, session: session),
            search: search ?? SearchServiceImpl(baseURL: baseURL, headers: headers, session: session),
            security: security ?? SecurityServiceImpl(baseURL: baseURL, headers: headers, session: session),
            tasks: tasks ?? TasksServiceImpl(baseURL: baseURL, headers: headers, session: session),
            threads: threads ?? ThreadsServiceImpl(baseURL: baseURL, headers: headers, session: session),
            users: users ?? UsersServiceImpl(baseURL: baseURL, headers: headers, session: session),
            views: views ?? ViewsServiceImpl(baseURL: baseURL, headers: headers, session: session)
        )
    }

    public static func stub(appFunctions: AppFunctionsService = AppFunctionsService(), apps: AppsService = AppsService(), bots: BotsService = BotsService(), chats: ChatsService = ChatsService(), common: CommonService = CommonService(), company: CompanyService = CompanyService(), customProperties: CustomPropertiesService = CustomPropertiesService(), drafts: DraftsService = DraftsService(), files: FilesService = FilesService(), groupTags: GroupTagsService = GroupTagsService(), importantMessages: ImportantMessagesService = ImportantMessagesService(), linkPreviews: LinkPreviewsService = LinkPreviewsService(), members: MembersService = MembersService(), messages: MessagesService = MessagesService(), oauth: OAuthService = OAuthService(), profile: ProfileService = ProfileService(), reactions: ReactionsService = ReactionsService(), readMembers: ReadMembersService = ReadMembersService(), search: SearchService = SearchService(), security: SecurityService = SecurityService(), tasks: TasksService = TasksService(), threads: ThreadsService = ThreadsService(), users: UsersService = UsersService(), views: ViewsService = ViewsService()) -> PachcaClient {
        PachcaClient(
            appFunctions: appFunctions,
            apps: apps,
            bots: bots,
            chats: chats,
            common: common,
            company: company,
            customProperties: customProperties,
            drafts: drafts,
            files: files,
            groupTags: groupTags,
            importantMessages: importantMessages,
            linkPreviews: linkPreviews,
            members: members,
            messages: messages,
            oauth: oauth,
            profile: profile,
            reactions: reactions,
            readMembers: readMembers,
            search: search,
            security: security,
            tasks: tasks,
            threads: threads,
            users: users,
            views: views
        )
    }
}

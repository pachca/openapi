package pachca

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// formValues turns a request into a form body (application/x-www-form-urlencoded):
// the fields go by their JSON names, empty ones are left out.
func formValues(v any) (url.Values, error) {
	data, err := json.Marshal(v)
	if err != nil {
		return nil, err
	}
	var fields map[string]any
	if err := json.Unmarshal(data, &fields); err != nil {
		return nil, err
	}
	form := url.Values{}
	for key, value := range fields {
		if value != nil {
			form.Set(key, fmt.Sprintf("%v", value))
		}
	}
	return form, nil
}

// errorFromResponse reads an error answer. Its body is either {"errors": [...]} or
// the OAuth form {"error", "error_description"}, which also comes with 400 and 403
// (insufficient_scope, invalid_grant): the body decides the type. An empty body or
// one that is not JSON (a 404 without a body, a proxy page) gives an ApiError with
// no errors. The status code stays in StatusCode.
func errorFromResponse(resp *http.Response) error {
	data, err := io.ReadAll(resp.Body)
	if err != nil {
		return fmt.Errorf("HTTP %d: %w", resp.StatusCode, err)
	}
	var probe struct {
		Errors json.RawMessage `json:"errors"`
		Error  *string         `json:"error"`
	}
	if json.Unmarshal(data, &probe) == nil && probe.Errors == nil && probe.Error != nil {
		var e OAuthError
		if err := json.Unmarshal(data, &e); err == nil {
			return &e
		}
	}
	var e ApiError
	if json.Unmarshal(data, &e) != nil {
		e = ApiError{}
	}
	e.StatusCode = resp.StatusCode
	return &e
}

const PachcaAuthorizeURL = "https://app.pachca.com/apps/authorize"

// AuthorizeURLParams describes the authorization link of the OAuth flow.
type AuthorizeURLParams struct {
	// ClientID of the bot
	ClientID string
	// RedirectURI is one of the bot's redirect addresses, matched exactly
	RedirectURI string
	// State is a random value you keep to recognise the return; each one is valid once
	State string
	// CodeChallenge of a pair from CreatePKCE
	CodeChallenge string
	// AuthorizeURL of another installation; PachcaAuthorizeURL when empty
	AuthorizeURL string
}

// BuildAuthorizeURL returns the authorization link for a message button: the consent screen with PKCE (S256).
func BuildAuthorizeURL(p AuthorizeURLParams) string {
	base := p.AuthorizeURL
	if base == "" {
		base = PachcaAuthorizeURL
	}
	query := url.Values{}
	query.Set("client_id", p.ClientID)
	query.Set("redirect_uri", p.RedirectURI)
	query.Set("response_type", "code")
	query.Set("state", p.State)
	query.Set("code_challenge", p.CodeChallenge)
	query.Set("code_challenge_method", "S256")
	return base + "?" + query.Encode()
}

// PKCE is a pair for the OAuth flow: keep CodeVerifier until the code exchange, put CodeChallenge into the link.
type PKCE struct {
	CodeVerifier  string
	CodeChallenge string
}

// CreatePKCE returns a random code verifier and its SHA-256 challenge.
func CreatePKCE() (PKCE, error) {
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return PKCE{}, err
	}
	verifier := base64.RawURLEncoding.EncodeToString(buf)
	sum := sha256.Sum256([]byte(verifier))
	return PKCE{CodeVerifier: verifier, CodeChallenge: base64.RawURLEncoding.EncodeToString(sum[:])}, nil
}

type authTransport struct {
	token string
	base  http.RoundTripper
}

func (t *authTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	req.Header.Set("Authorization", "Bearer "+t.token)
	return t.base.RoundTrip(req)
}

type AppFunctionsService interface {
	ListAppFunctions(ctx context.Context, appId string) (*ListAppFunctionsResponse, error)
	ReadAppFunction(ctx context.Context, appId string, fn string, params *ReadAppFunctionParams) (*any, error)
	SearchAppFunctions(ctx context.Context, appId string, params SearchAppFunctionsParams) (*SearchAppFunctionsResponse, error)
	CallAppFunction(ctx context.Context, appId string, fn string, request AppFunctionCallRequest) (*any, error)
}

type AppFunctionsServiceStub struct{}

func (s *AppFunctionsServiceStub) ListAppFunctions(ctx context.Context, appId string) (*ListAppFunctionsResponse, error) {
	return nil, NotImplementedError{Method: "App functions.listAppFunctions"}
}

func (s *AppFunctionsServiceStub) ReadAppFunction(ctx context.Context, appId string, fn string, params *ReadAppFunctionParams) (*any, error) {
	return nil, NotImplementedError{Method: "App functions.readAppFunction"}
}

func (s *AppFunctionsServiceStub) SearchAppFunctions(ctx context.Context, appId string, params SearchAppFunctionsParams) (*SearchAppFunctionsResponse, error) {
	return nil, NotImplementedError{Method: "App functions.searchAppFunctions"}
}

func (s *AppFunctionsServiceStub) CallAppFunction(ctx context.Context, appId string, fn string, request AppFunctionCallRequest) (*any, error) {
	return nil, NotImplementedError{Method: "App functions.callAppFunction"}
}

type AppFunctionsServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *AppFunctionsServiceImpl) ListAppFunctions(ctx context.Context, appId string) (*ListAppFunctionsResponse, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/app_functions/%v", s.baseURL, appId), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListAppFunctionsResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppFunctionsServiceImpl) ReadAppFunction(ctx context.Context, appId string, fn string, params *ReadAppFunctionParams) (*any, error) {
	u, err := url.Parse(fmt.Sprintf("%s/app_functions/%v/%v", s.baseURL, appId, fn))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.Args != nil {
		q.Set("args", fmt.Sprintf("%v", *params.Args))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result any
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppFunctionsServiceImpl) SearchAppFunctions(ctx context.Context, appId string, params SearchAppFunctionsParams) (*SearchAppFunctionsResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/app_functions/%v/search", s.baseURL, appId))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	q.Set("query", fmt.Sprintf("%v", params.Query))
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result SearchAppFunctionsResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppFunctionsServiceImpl) CallAppFunction(ctx context.Context, appId string, fn string, request AppFunctionCallRequest) (*any, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/app_functions/%v/%v", s.baseURL, appId, fn), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result any
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

type AppsService interface {
	ListApps(ctx context.Context) (*ListAppsResponse, error)
	GetApp(ctx context.Context, id string) (*PachcaApp, error)
	GetAppAccess(ctx context.Context, id string) (*AppAccess, error)
	ListAppAudiences(ctx context.Context, id string) (*ListAppAudiencesResponse, error)
	ListAppBots(ctx context.Context, id string) (*ListAppBotsResponse, error)
	ListAppConnectors(ctx context.Context, id string) (*ListAppConnectorsResponse, error)
	ListAppFunctionContracts(ctx context.Context, id string) (*ListAppFunctionContractsResponse, error)
	GetAppDependencies(ctx context.Context, id string) (*GetAppDependenciesResponse, error)
	GetAppLimits(ctx context.Context, id string) (*AppLimits, error)
	ListAppLogs(ctx context.Context, id string, params *ListAppLogsParams) (*ListAppLogsResponse, error)
	ListAppSchedules(ctx context.Context, id string) (*ListAppSchedulesResponse, error)
	ListAppSecrets(ctx context.Context, id string) (*ListAppSecretsResponse, error)
	GetAppSource(ctx context.Context, id string) (*AppSource, error)
	SearchApps(ctx context.Context, params SearchAppsParams) (*SearchAppsResponse, error)
	CreateApp(ctx context.Context, request AppCreateRequest) (*PachcaApp, error)
	CancelAppSchedule(ctx context.Context, id string, scheduleId string) error
	PauseAppSchedule(ctx context.Context, id string, scheduleId string) error
	ResumeAppSchedule(ctx context.Context, id string, scheduleId string) error
	StopAppSchedule(ctx context.Context, id string, scheduleId string) error
	CreateAppVersion(ctx context.Context, id string, request AppVersionRequest) (*AppRelease, error)
	UpdateApp(ctx context.Context, id string, request AppUpdateRequest) (*PachcaApp, error)
	UpdateAppAccess(ctx context.Context, id string, rules []AppAudienceRule) (*AppAccess, error)
	UpdateAppAudience(ctx context.Context, id string, name string, rules []AppAudienceRule) (*UpdateAppAudienceResponse, error)
	SetAppBot(ctx context.Context, id string, name string, request AppBotRequest) error
	SetAppConnector(ctx context.Context, id string, name string, request AppConnectorRequest) error
	SetAppSecret(ctx context.Context, id string, name string, value string) error
	DeleteApp(ctx context.Context, id string) error
	DeleteAppBot(ctx context.Context, id string, name string) error
	DeleteAppConnector(ctx context.Context, id string, name string) error
	DeleteAppSecret(ctx context.Context, id string, name string) error
}

type AppsServiceStub struct{}

func (s *AppsServiceStub) ListApps(ctx context.Context) (*ListAppsResponse, error) {
	return nil, NotImplementedError{Method: "Apps.listApps"}
}

func (s *AppsServiceStub) GetApp(ctx context.Context, id string) (*PachcaApp, error) {
	return nil, NotImplementedError{Method: "Apps.getApp"}
}

func (s *AppsServiceStub) GetAppAccess(ctx context.Context, id string) (*AppAccess, error) {
	return nil, NotImplementedError{Method: "Apps.getAppAccess"}
}

func (s *AppsServiceStub) ListAppAudiences(ctx context.Context, id string) (*ListAppAudiencesResponse, error) {
	return nil, NotImplementedError{Method: "Apps.listAppAudiences"}
}

func (s *AppsServiceStub) ListAppBots(ctx context.Context, id string) (*ListAppBotsResponse, error) {
	return nil, NotImplementedError{Method: "Apps.listAppBots"}
}

func (s *AppsServiceStub) ListAppConnectors(ctx context.Context, id string) (*ListAppConnectorsResponse, error) {
	return nil, NotImplementedError{Method: "Apps.listAppConnectors"}
}

func (s *AppsServiceStub) ListAppFunctionContracts(ctx context.Context, id string) (*ListAppFunctionContractsResponse, error) {
	return nil, NotImplementedError{Method: "Apps.listAppFunctionContracts"}
}

func (s *AppsServiceStub) GetAppDependencies(ctx context.Context, id string) (*GetAppDependenciesResponse, error) {
	return nil, NotImplementedError{Method: "Apps.getAppDependencies"}
}

func (s *AppsServiceStub) GetAppLimits(ctx context.Context, id string) (*AppLimits, error) {
	return nil, NotImplementedError{Method: "Apps.getAppLimits"}
}

func (s *AppsServiceStub) ListAppLogs(ctx context.Context, id string, params *ListAppLogsParams) (*ListAppLogsResponse, error) {
	return nil, NotImplementedError{Method: "Apps.listAppLogs"}
}

func (s *AppsServiceStub) ListAppSchedules(ctx context.Context, id string) (*ListAppSchedulesResponse, error) {
	return nil, NotImplementedError{Method: "Apps.listAppSchedules"}
}

func (s *AppsServiceStub) ListAppSecrets(ctx context.Context, id string) (*ListAppSecretsResponse, error) {
	return nil, NotImplementedError{Method: "Apps.listAppSecrets"}
}

func (s *AppsServiceStub) GetAppSource(ctx context.Context, id string) (*AppSource, error) {
	return nil, NotImplementedError{Method: "Apps.getAppSource"}
}

func (s *AppsServiceStub) SearchApps(ctx context.Context, params SearchAppsParams) (*SearchAppsResponse, error) {
	return nil, NotImplementedError{Method: "Apps.searchApps"}
}

func (s *AppsServiceStub) CreateApp(ctx context.Context, request AppCreateRequest) (*PachcaApp, error) {
	return nil, NotImplementedError{Method: "Apps.createApp"}
}

func (s *AppsServiceStub) CancelAppSchedule(ctx context.Context, id string, scheduleId string) error {
	return NotImplementedError{Method: "Apps.cancelAppSchedule"}
}

func (s *AppsServiceStub) PauseAppSchedule(ctx context.Context, id string, scheduleId string) error {
	return NotImplementedError{Method: "Apps.pauseAppSchedule"}
}

func (s *AppsServiceStub) ResumeAppSchedule(ctx context.Context, id string, scheduleId string) error {
	return NotImplementedError{Method: "Apps.resumeAppSchedule"}
}

func (s *AppsServiceStub) StopAppSchedule(ctx context.Context, id string, scheduleId string) error {
	return NotImplementedError{Method: "Apps.stopAppSchedule"}
}

func (s *AppsServiceStub) CreateAppVersion(ctx context.Context, id string, request AppVersionRequest) (*AppRelease, error) {
	return nil, NotImplementedError{Method: "Apps.createAppVersion"}
}

func (s *AppsServiceStub) UpdateApp(ctx context.Context, id string, request AppUpdateRequest) (*PachcaApp, error) {
	return nil, NotImplementedError{Method: "Apps.updateApp"}
}

func (s *AppsServiceStub) UpdateAppAccess(ctx context.Context, id string, rules []AppAudienceRule) (*AppAccess, error) {
	return nil, NotImplementedError{Method: "Apps.updateAppAccess"}
}

func (s *AppsServiceStub) UpdateAppAudience(ctx context.Context, id string, name string, rules []AppAudienceRule) (*UpdateAppAudienceResponse, error) {
	return nil, NotImplementedError{Method: "Apps.updateAppAudience"}
}

func (s *AppsServiceStub) SetAppBot(ctx context.Context, id string, name string, request AppBotRequest) error {
	return NotImplementedError{Method: "Apps.setAppBot"}
}

func (s *AppsServiceStub) SetAppConnector(ctx context.Context, id string, name string, request AppConnectorRequest) error {
	return NotImplementedError{Method: "Apps.setAppConnector"}
}

func (s *AppsServiceStub) SetAppSecret(ctx context.Context, id string, name string, value string) error {
	return NotImplementedError{Method: "Apps.setAppSecret"}
}

func (s *AppsServiceStub) DeleteApp(ctx context.Context, id string) error {
	return NotImplementedError{Method: "Apps.deleteApp"}
}

func (s *AppsServiceStub) DeleteAppBot(ctx context.Context, id string, name string) error {
	return NotImplementedError{Method: "Apps.deleteAppBot"}
}

func (s *AppsServiceStub) DeleteAppConnector(ctx context.Context, id string, name string) error {
	return NotImplementedError{Method: "Apps.deleteAppConnector"}
}

func (s *AppsServiceStub) DeleteAppSecret(ctx context.Context, id string, name string) error {
	return NotImplementedError{Method: "Apps.deleteAppSecret"}
}

type AppsServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *AppsServiceImpl) ListApps(ctx context.Context) (*ListAppsResponse, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/apps", s.baseURL), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListAppsResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) GetApp(ctx context.Context, id string) (*PachcaApp, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/apps/%v", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data PachcaApp `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) GetAppAccess(ctx context.Context, id string) (*AppAccess, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/apps/%v/access", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data AppAccess `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) ListAppAudiences(ctx context.Context, id string) (*ListAppAudiencesResponse, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/apps/%v/audiences", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListAppAudiencesResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) ListAppBots(ctx context.Context, id string) (*ListAppBotsResponse, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/apps/%v/bots", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListAppBotsResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) ListAppConnectors(ctx context.Context, id string) (*ListAppConnectorsResponse, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/apps/%v/connectors", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListAppConnectorsResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) ListAppFunctionContracts(ctx context.Context, id string) (*ListAppFunctionContractsResponse, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/apps/%v/contract", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListAppFunctionContractsResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) GetAppDependencies(ctx context.Context, id string) (*GetAppDependenciesResponse, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/apps/%v/dependencies", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result GetAppDependenciesResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) GetAppLimits(ctx context.Context, id string) (*AppLimits, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/apps/%v/limits", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data AppLimits `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) ListAppLogs(ctx context.Context, id string, params *ListAppLogsParams) (*ListAppLogsResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/apps/%v/logs", s.baseURL, id))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.N != nil {
		q.Set("n", fmt.Sprintf("%v", *params.N))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListAppLogsResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) ListAppSchedules(ctx context.Context, id string) (*ListAppSchedulesResponse, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/apps/%v/schedules", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListAppSchedulesResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) ListAppSecrets(ctx context.Context, id string) (*ListAppSecretsResponse, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/apps/%v/secrets", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListAppSecretsResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) GetAppSource(ctx context.Context, id string) (*AppSource, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/apps/%v/source", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data AppSource `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) SearchApps(ctx context.Context, params SearchAppsParams) (*SearchAppsResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/apps/search", s.baseURL))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	q.Set("query", fmt.Sprintf("%v", params.Query))
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result SearchAppsResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) CreateApp(ctx context.Context, request AppCreateRequest) (*PachcaApp, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/apps", s.baseURL), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusCreated:
		var result struct {
			Data PachcaApp `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) CancelAppSchedule(ctx context.Context, id string, scheduleId string) error {
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/apps/%v/schedules/%v/cancel", s.baseURL, id, scheduleId), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) PauseAppSchedule(ctx context.Context, id string, scheduleId string) error {
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/apps/%v/schedules/%v/pause", s.baseURL, id, scheduleId), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) ResumeAppSchedule(ctx context.Context, id string, scheduleId string) error {
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/apps/%v/schedules/%v/resume", s.baseURL, id, scheduleId), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) StopAppSchedule(ctx context.Context, id string, scheduleId string) error {
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/apps/%v/schedules/%v/stop", s.baseURL, id, scheduleId), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) CreateAppVersion(ctx context.Context, id string, request AppVersionRequest) (*AppRelease, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/apps/%v/versions", s.baseURL, id), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data AppRelease `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) UpdateApp(ctx context.Context, id string, request AppUpdateRequest) (*PachcaApp, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/apps/%v", s.baseURL, id), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data PachcaApp `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) UpdateAppAccess(ctx context.Context, id string, rules []AppAudienceRule) (*AppAccess, error) {
	body, err := json.Marshal(map[string]any{"rules": rules})
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/apps/%v/access", s.baseURL, id), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data AppAccess `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) UpdateAppAudience(ctx context.Context, id string, name string, rules []AppAudienceRule) (*UpdateAppAudienceResponse, error) {
	body, err := json.Marshal(map[string]any{"rules": rules})
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/apps/%v/audiences/%v", s.baseURL, id, name), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result UpdateAppAudienceResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) SetAppBot(ctx context.Context, id string, name string, request AppBotRequest) error {
	body, err := json.Marshal(request)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/apps/%v/bots/%v", s.baseURL, id, name), bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) SetAppConnector(ctx context.Context, id string, name string, request AppConnectorRequest) error {
	body, err := json.Marshal(request)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/apps/%v/connectors/%v", s.baseURL, id, name), bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) SetAppSecret(ctx context.Context, id string, name string, value string) error {
	body, err := json.Marshal(map[string]any{"value": value})
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/apps/%v/secrets/%v", s.baseURL, id, name), bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) DeleteApp(ctx context.Context, id string) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/apps/%v", s.baseURL, id), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) DeleteAppBot(ctx context.Context, id string, name string) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/apps/%v/bots/%v", s.baseURL, id, name), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) DeleteAppConnector(ctx context.Context, id string, name string) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/apps/%v/connectors/%v", s.baseURL, id, name), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *AppsServiceImpl) DeleteAppSecret(ctx context.Context, id string, name string) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/apps/%v/secrets/%v", s.baseURL, id, name), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

type SecurityService interface {
	GetAuditEvents(ctx context.Context, params *GetAuditEventsParams) (*GetAuditEventsResponse, error)
	GetAuditEventsAll(ctx context.Context, params *GetAuditEventsParams) ([]AuditEvent, error)
}

type SecurityServiceStub struct{}

func (s *SecurityServiceStub) GetAuditEvents(ctx context.Context, params *GetAuditEventsParams) (*GetAuditEventsResponse, error) {
	return nil, NotImplementedError{Method: "Security.getAuditEvents"}
}

func (s *SecurityServiceStub) GetAuditEventsAll(ctx context.Context, params *GetAuditEventsParams) ([]AuditEvent, error) {
	return nil, NotImplementedError{Method: "Security.getAuditEventsAll"}
}

type SecurityServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *SecurityServiceImpl) GetAuditEvents(ctx context.Context, params *GetAuditEventsParams) (*GetAuditEventsResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/audit_events", s.baseURL))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.StartTime != nil {
		q.Set("start_time", params.StartTime.Format(time.RFC3339))
	}
	if params != nil && params.EndTime != nil {
		q.Set("end_time", params.EndTime.Format(time.RFC3339))
	}
	if params != nil && params.EventKey != nil {
		q.Set("event_key", string(*params.EventKey))
	}
	if params != nil && params.ActorID != nil {
		q.Set("actor_id", fmt.Sprintf("%v", *params.ActorID))
	}
	if params != nil && params.ActorType != nil {
		q.Set("actor_type", fmt.Sprintf("%v", *params.ActorType))
	}
	if params != nil && params.EntityID != nil {
		q.Set("entity_id", fmt.Sprintf("%v", *params.EntityID))
	}
	if params != nil && params.EntityType != nil {
		q.Set("entity_type", fmt.Sprintf("%v", *params.EntityType))
	}
	if params != nil && params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params != nil && params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result GetAuditEventsResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *SecurityServiceImpl) GetAuditEventsAll(ctx context.Context, params *GetAuditEventsParams) ([]AuditEvent, error) {
	if params == nil {
		params = &GetAuditEventsParams{}
	}
	var items []AuditEvent
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.GetAuditEvents(ctx, params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		if result.Meta.Paginate.HasNext != nil {
			hasNext = *result.Meta.Paginate.HasNext
		}
	}
	return items, nil
}

type BotsService interface {
	ListBots(ctx context.Context, params *ListBotsParams) (*ListBotsResponse, error)
	ListBotsAll(ctx context.Context, params *ListBotsParams) ([]BotResponse, error)
	GetBot(ctx context.Context, id int32) (*BotResponse, error)
	GetBotScopes(ctx context.Context, id int32) (*BotScopeCatalog, error)
	ListBotTokens(ctx context.Context, id int32, params *ListBotTokensParams) (*ListBotTokensResponse, error)
	ListBotTokensAll(ctx context.Context, id int32, params *ListBotTokensParams) ([]BotAccessToken, error)
	ListCompanyBots(ctx context.Context, params *ListCompanyBotsParams) (*ListCompanyBotsResponse, error)
	ListCompanyBotsAll(ctx context.Context, params *ListCompanyBotsParams) ([]CompanyBotResponse, error)
	GetWebhookEvents(ctx context.Context, params *GetWebhookEventsParams) (*GetWebhookEventsResponse, error)
	GetWebhookEventsAll(ctx context.Context, params *GetWebhookEventsParams) ([]WebhookEvent, error)
	PollWebhookEvents(ctx context.Context, options *PollWebhookEventsOptions, handler func(WebhookEvent) error) error
	PollWebhookPayloads(ctx context.Context, options *PollWebhookEventsOptions, handler func(WebhookPayloadUnion) error) error
	GetWebhookEventsStream(ctx context.Context) (*WebhookEventsStream, error)
	SelfRecreateBotToken(ctx context.Context) (*BotSelfTokenResponse, error)
	CreateBot(ctx context.Context, request BotCreateRequest) (*BotCreateResponse, error)
	RecreateBotToken(ctx context.Context, id int32) (*BotCreateResponse, error)
	RotateBotClientSecret(ctx context.Context, id int32) (*BotResponse, error)
	CreateBotToken(ctx context.Context, id int32, request BotTokenCreateRequest) (*BotAccessToken, error)
	ReissueBotToken(ctx context.Context, id int32, tokenId int64) (*BotAccessToken, error)
	SelfUpdateBotWebhook(ctx context.Context, request BotWebhookSelfUpdateRequest) (*BotSelfResponse, error)
	UpdateBot(ctx context.Context, id int32, request BotUpdateRequest) (*BotResponse, error)
	UpdateBotAvatar(ctx context.Context, id int32, image io.Reader) (*AvatarData, error)
	UpdateBotToken(ctx context.Context, id int32, tokenId int64, request BotTokenUpdateRequest) (*BotAccessToken, error)
	DeleteBot(ctx context.Context, id int32) error
	DeleteBotAvatar(ctx context.Context, id int32) error
	DeleteBotToken(ctx context.Context, id int32, tokenId int64) error
	DeleteWebhookEvent(ctx context.Context, id string) error
}

type PollWebhookEventsOptions struct {
	Limit              *int32
	Interval           time.Duration
	CreatedAfter       *time.Time
	MaxSeenDeliveryIDs int
}

type BotsServiceStub struct{}

func (s *BotsServiceStub) ListBots(ctx context.Context, params *ListBotsParams) (*ListBotsResponse, error) {
	return nil, NotImplementedError{Method: "Bots.listBots"}
}

func (s *BotsServiceStub) ListBotsAll(ctx context.Context, params *ListBotsParams) ([]BotResponse, error) {
	return nil, NotImplementedError{Method: "Bots.listBotsAll"}
}

func (s *BotsServiceStub) GetBot(ctx context.Context, id int32) (*BotResponse, error) {
	return nil, NotImplementedError{Method: "Bots.getBot"}
}

func (s *BotsServiceStub) GetBotScopes(ctx context.Context, id int32) (*BotScopeCatalog, error) {
	return nil, NotImplementedError{Method: "Bots.getBotScopes"}
}

func (s *BotsServiceStub) ListBotTokens(ctx context.Context, id int32, params *ListBotTokensParams) (*ListBotTokensResponse, error) {
	return nil, NotImplementedError{Method: "Bots.listBotTokens"}
}

func (s *BotsServiceStub) ListBotTokensAll(ctx context.Context, id int32, params *ListBotTokensParams) ([]BotAccessToken, error) {
	return nil, NotImplementedError{Method: "Bots.listBotTokensAll"}
}

func (s *BotsServiceStub) ListCompanyBots(ctx context.Context, params *ListCompanyBotsParams) (*ListCompanyBotsResponse, error) {
	return nil, NotImplementedError{Method: "Bots.listCompanyBots"}
}

func (s *BotsServiceStub) ListCompanyBotsAll(ctx context.Context, params *ListCompanyBotsParams) ([]CompanyBotResponse, error) {
	return nil, NotImplementedError{Method: "Bots.listCompanyBotsAll"}
}

func (s *BotsServiceStub) GetWebhookEvents(ctx context.Context, params *GetWebhookEventsParams) (*GetWebhookEventsResponse, error) {
	return nil, NotImplementedError{Method: "Bots.getWebhookEvents"}
}

func (s *BotsServiceStub) GetWebhookEventsAll(ctx context.Context, params *GetWebhookEventsParams) ([]WebhookEvent, error) {
	return nil, NotImplementedError{Method: "Bots.getWebhookEventsAll"}
}

func (s *BotsServiceStub) PollWebhookEvents(ctx context.Context, options *PollWebhookEventsOptions, handler func(WebhookEvent) error) error {
	return NotImplementedError{Method: "Bots.pollWebhookEvents"}
}

func (s *BotsServiceStub) PollWebhookPayloads(ctx context.Context, options *PollWebhookEventsOptions, handler func(WebhookPayloadUnion) error) error {
	return NotImplementedError{Method: "Bots.pollWebhookPayloads"}
}

func (s *BotsServiceStub) GetWebhookEventsStream(ctx context.Context) (*WebhookEventsStream, error) {
	return nil, NotImplementedError{Method: "Bots.getWebhookEventsStream"}
}

func (s *BotsServiceStub) SelfRecreateBotToken(ctx context.Context) (*BotSelfTokenResponse, error) {
	return nil, NotImplementedError{Method: "Bots.selfRecreateBotToken"}
}

func (s *BotsServiceStub) CreateBot(ctx context.Context, request BotCreateRequest) (*BotCreateResponse, error) {
	return nil, NotImplementedError{Method: "Bots.createBot"}
}

func (s *BotsServiceStub) RecreateBotToken(ctx context.Context, id int32) (*BotCreateResponse, error) {
	return nil, NotImplementedError{Method: "Bots.recreateBotToken"}
}

func (s *BotsServiceStub) RotateBotClientSecret(ctx context.Context, id int32) (*BotResponse, error) {
	return nil, NotImplementedError{Method: "Bots.rotateBotClientSecret"}
}

func (s *BotsServiceStub) CreateBotToken(ctx context.Context, id int32, request BotTokenCreateRequest) (*BotAccessToken, error) {
	return nil, NotImplementedError{Method: "Bots.createBotToken"}
}

func (s *BotsServiceStub) ReissueBotToken(ctx context.Context, id int32, tokenId int64) (*BotAccessToken, error) {
	return nil, NotImplementedError{Method: "Bots.reissueBotToken"}
}

func (s *BotsServiceStub) SelfUpdateBotWebhook(ctx context.Context, request BotWebhookSelfUpdateRequest) (*BotSelfResponse, error) {
	return nil, NotImplementedError{Method: "Bots.selfUpdateBotWebhook"}
}

func (s *BotsServiceStub) UpdateBot(ctx context.Context, id int32, request BotUpdateRequest) (*BotResponse, error) {
	return nil, NotImplementedError{Method: "Bots.updateBot"}
}

func (s *BotsServiceStub) UpdateBotAvatar(ctx context.Context, id int32, image io.Reader) (*AvatarData, error) {
	return nil, NotImplementedError{Method: "Bots.updateBotAvatar"}
}

func (s *BotsServiceStub) UpdateBotToken(ctx context.Context, id int32, tokenId int64, request BotTokenUpdateRequest) (*BotAccessToken, error) {
	return nil, NotImplementedError{Method: "Bots.updateBotToken"}
}

func (s *BotsServiceStub) DeleteBot(ctx context.Context, id int32) error {
	return NotImplementedError{Method: "Bots.deleteBot"}
}

func (s *BotsServiceStub) DeleteBotAvatar(ctx context.Context, id int32) error {
	return NotImplementedError{Method: "Bots.deleteBotAvatar"}
}

func (s *BotsServiceStub) DeleteBotToken(ctx context.Context, id int32, tokenId int64) error {
	return NotImplementedError{Method: "Bots.deleteBotToken"}
}

func (s *BotsServiceStub) DeleteWebhookEvent(ctx context.Context, id string) error {
	return NotImplementedError{Method: "Bots.deleteWebhookEvent"}
}

type BotsServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *BotsServiceImpl) ListBots(ctx context.Context, params *ListBotsParams) (*ListBotsResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/bots", s.baseURL))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.Query != nil {
		q.Set("query", fmt.Sprintf("%v", *params.Query))
	}
	if params != nil && params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params != nil && params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListBotsResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *BotsServiceImpl) ListBotsAll(ctx context.Context, params *ListBotsParams) ([]BotResponse, error) {
	if params == nil {
		params = &ListBotsParams{}
	}
	var items []BotResponse
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.ListBots(ctx, params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		if result.Meta.Paginate.HasNext != nil {
			hasNext = *result.Meta.Paginate.HasNext
		}
	}
	return items, nil
}

func (s *BotsServiceImpl) GetBot(ctx context.Context, id int32) (*BotResponse, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/bots/%v", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data BotResponse `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *BotsServiceImpl) GetBotScopes(ctx context.Context, id int32) (*BotScopeCatalog, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/bots/%v/scopes", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result BotScopeCatalog
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *BotsServiceImpl) ListBotTokens(ctx context.Context, id int32, params *ListBotTokensParams) (*ListBotTokensResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/bots/%v/tokens", s.baseURL, id))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params != nil && params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListBotTokensResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *BotsServiceImpl) ListBotTokensAll(ctx context.Context, id int32, params *ListBotTokensParams) ([]BotAccessToken, error) {
	if params == nil {
		params = &ListBotTokensParams{}
	}
	var items []BotAccessToken
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.ListBotTokens(ctx, id, params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		if result.Meta.Paginate.HasNext != nil {
			hasNext = *result.Meta.Paginate.HasNext
		}
	}
	return items, nil
}

func (s *BotsServiceImpl) ListCompanyBots(ctx context.Context, params *ListCompanyBotsParams) (*ListCompanyBotsResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/company/bots", s.baseURL))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.Query != nil {
		q.Set("query", fmt.Sprintf("%v", *params.Query))
	}
	if params != nil && params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params != nil && params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListCompanyBotsResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *BotsServiceImpl) ListCompanyBotsAll(ctx context.Context, params *ListCompanyBotsParams) ([]CompanyBotResponse, error) {
	if params == nil {
		params = &ListCompanyBotsParams{}
	}
	var items []CompanyBotResponse
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.ListCompanyBots(ctx, params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		if result.Meta.Paginate.HasNext != nil {
			hasNext = *result.Meta.Paginate.HasNext
		}
	}
	return items, nil
}

func (s *BotsServiceImpl) GetWebhookEvents(ctx context.Context, params *GetWebhookEventsParams) (*GetWebhookEventsResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/webhooks/events", s.baseURL))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params != nil && params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result GetWebhookEventsResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *BotsServiceImpl) GetWebhookEventsAll(ctx context.Context, params *GetWebhookEventsParams) ([]WebhookEvent, error) {
	if params == nil {
		params = &GetWebhookEventsParams{}
	}
	var items []WebhookEvent
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.GetWebhookEvents(ctx, params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		if result.Meta.Paginate.HasNext != nil {
			hasNext = *result.Meta.Paginate.HasNext
		}
	}
	return items, nil
}

func (s *BotsServiceImpl) PollWebhookEvents(ctx context.Context, options *PollWebhookEventsOptions, handler func(WebhookEvent) error) error {
	if handler == nil {
		return errors.New("handler must not be nil")
	}
	if options == nil {
		options = &PollWebhookEventsOptions{}
	}
	interval := options.Interval
	if interval == 0 {
		interval = 5 * time.Second
	}
	createdAfter := options.CreatedAfter
	if createdAfter == nil {
		now := time.Now()
		createdAfter = &now
	}
	maxSeenDeliveryIDs := options.MaxSeenDeliveryIDs
	if maxSeenDeliveryIDs == 0 {
		maxSeenDeliveryIDs = 5000
	}
	if maxSeenDeliveryIDs < 0 {
		return errors.New("MaxSeenDeliveryIDs must be greater than 0")
	}

	seenIDOrder := make([]string, 0, maxSeenDeliveryIDs)
	seenIDs := make(map[string]struct{}, maxSeenDeliveryIDs)
	remember := func(id string) bool {
		if _, ok := seenIDs[id]; ok {
			return false
		}
		seenIDs[id] = struct{}{}
		seenIDOrder = append(seenIDOrder, id)
		for len(seenIDOrder) > maxSeenDeliveryIDs {
			oldest := seenIDOrder[0]
			seenIDOrder = seenIDOrder[1:]
			delete(seenIDs, oldest)
		}
		return true
	}

	for {
		var cursor *string
		hasNext := true
		for hasNext {
			params := &GetWebhookEventsParams{Limit: options.Limit, Cursor: cursor}
			response, err := s.GetWebhookEvents(ctx, params)
			if err != nil {
				return err
			}
			pageHasRecentEvents := false
			for i := len(response.Data) - 1; i >= 0; i-- {
				event := response.Data[i]
				matchesCreatedAfter := !event.CreatedAt.Before(*createdAfter)
				if matchesCreatedAfter {
					pageHasRecentEvents = true
				}
				if matchesCreatedAfter && remember(event.ID) {
					if err := handler(event); err != nil {
						return err
					}
				}
			}
			nextPage := response.Meta.Paginate.NextPage
			cursor = &nextPage
			if response.Meta.Paginate.HasNext != nil {
				hasNext = *response.Meta.Paginate.HasNext
			} else {
				hasNext = len(response.Data) > 0
			}
			hasNext = hasNext && pageHasRecentEvents
		}

		timer := time.NewTimer(interval)
		select {
		case <-ctx.Done():
			timer.Stop()
			return ctx.Err()
		case <-timer.C:
		}
	}
}

func (s *BotsServiceImpl) PollWebhookPayloads(ctx context.Context, options *PollWebhookEventsOptions, handler func(WebhookPayloadUnion) error) error {
	if handler == nil {
		return errors.New("handler must not be nil")
	}
	return s.PollWebhookEvents(ctx, options, func(event WebhookEvent) error {
		return handler(event.Payload)
	})
}

func (s *BotsServiceImpl) GetWebhookEventsStream(ctx context.Context) (*WebhookEventsStream, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/webhooks/events/stream", s.baseURL), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data WebhookEventsStream `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *BotsServiceImpl) SelfRecreateBotToken(ctx context.Context) (*BotSelfTokenResponse, error) {
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/bot/recreate_token", s.baseURL), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data BotSelfTokenResponse `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *BotsServiceImpl) CreateBot(ctx context.Context, request BotCreateRequest) (*BotCreateResponse, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/bots", s.baseURL), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusCreated:
		var result struct {
			Data BotCreateResponse `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *BotsServiceImpl) RecreateBotToken(ctx context.Context, id int32) (*BotCreateResponse, error) {
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/bots/%v/recreate_token", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data BotCreateResponse `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *BotsServiceImpl) RotateBotClientSecret(ctx context.Context, id int32) (*BotResponse, error) {
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/bots/%v/rotate_client_secret", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data BotResponse `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *BotsServiceImpl) CreateBotToken(ctx context.Context, id int32, request BotTokenCreateRequest) (*BotAccessToken, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/bots/%v/tokens", s.baseURL, id), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusCreated:
		var result struct {
			Data BotAccessToken `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *BotsServiceImpl) ReissueBotToken(ctx context.Context, id int32, tokenId int64) (*BotAccessToken, error) {
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/bots/%v/tokens/%v/reissue", s.baseURL, id, tokenId), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data BotAccessToken `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *BotsServiceImpl) SelfUpdateBotWebhook(ctx context.Context, request BotWebhookSelfUpdateRequest) (*BotSelfResponse, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/bot/webhook", s.baseURL), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data BotSelfResponse `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *BotsServiceImpl) UpdateBot(ctx context.Context, id int32, request BotUpdateRequest) (*BotResponse, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/bots/%v", s.baseURL, id), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data BotResponse `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *BotsServiceImpl) UpdateBotAvatar(ctx context.Context, id int32, image io.Reader) (*AvatarData, error) {
	pr, pw := io.Pipe()
	writer := multipart.NewWriter(pw)
	go func() {
		defer pw.Close()
		defer writer.Close()
		part, err := writer.CreateFormFile("image", "upload")
		if err != nil {
			pw.CloseWithError(err)
			return
		}
		if _, err := io.Copy(part, image); err != nil {
			pw.CloseWithError(err)
			return
		}
	}()
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/bots/%v/avatar", s.baseURL, id), pr)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", writer.FormDataContentType())
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data AvatarData `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *BotsServiceImpl) UpdateBotToken(ctx context.Context, id int32, tokenId int64, request BotTokenUpdateRequest) (*BotAccessToken, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/bots/%v/tokens/%v", s.baseURL, id, tokenId), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data BotAccessToken `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *BotsServiceImpl) DeleteBot(ctx context.Context, id int32) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/bots/%v", s.baseURL, id), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *BotsServiceImpl) DeleteBotAvatar(ctx context.Context, id int32) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/bots/%v/avatar", s.baseURL, id), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *BotsServiceImpl) DeleteBotToken(ctx context.Context, id int32, tokenId int64) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/bots/%v/tokens/%v", s.baseURL, id, tokenId), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *BotsServiceImpl) DeleteWebhookEvent(ctx context.Context, id string) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/webhooks/events/%v", s.baseURL, id), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

type ChatsService interface {
	ListChats(ctx context.Context, params *ListChatsParams) (*ListChatsResponse, error)
	ListChatsAll(ctx context.Context, params *ListChatsParams) ([]Chat, error)
	GetChat(ctx context.Context, id int32) (*Chat, error)
	DownloadExport(ctx context.Context, id int32) (string, error)
	ListCompanyChats(ctx context.Context, params *ListCompanyChatsParams) (*ListCompanyChatsResponse, error)
	ListCompanyChatsAll(ctx context.Context, params *ListCompanyChatsParams) ([]Chat, error)
	CreateChat(ctx context.Context, request ChatCreateRequest) (*CreateChatResponse, error)
	RequestExport(ctx context.Context, request ExportRequest) (*ChatExport, error)
	CreateVideoRoomLink(ctx context.Context, request VideoRoomLinkCreateRequest) (*VideoRoomLink, error)
	UpdateChat(ctx context.Context, id int32, request ChatUpdateRequest) (*Chat, error)
	ArchiveChat(ctx context.Context, id int32) error
	UpdateChatAvatar(ctx context.Context, id int32, image io.Reader) (*AvatarData, error)
	MarkChatRead(ctx context.Context, id int32) (*ChatReadPosition, error)
	UnarchiveChat(ctx context.Context, id int32) error
	MarkChatUnread(ctx context.Context, id int32, request MarkChatUnreadRequest) error
	DeleteChatAvatar(ctx context.Context, id int32) error
}

type ChatsServiceStub struct{}

func (s *ChatsServiceStub) ListChats(ctx context.Context, params *ListChatsParams) (*ListChatsResponse, error) {
	return nil, NotImplementedError{Method: "Chats.listChats"}
}

func (s *ChatsServiceStub) ListChatsAll(ctx context.Context, params *ListChatsParams) ([]Chat, error) {
	return nil, NotImplementedError{Method: "Chats.listChatsAll"}
}

func (s *ChatsServiceStub) GetChat(ctx context.Context, id int32) (*Chat, error) {
	return nil, NotImplementedError{Method: "Chats.getChat"}
}

func (s *ChatsServiceStub) DownloadExport(ctx context.Context, id int32) (string, error) {
	return "", NotImplementedError{Method: "Chats.downloadExport"}
}

func (s *ChatsServiceStub) ListCompanyChats(ctx context.Context, params *ListCompanyChatsParams) (*ListCompanyChatsResponse, error) {
	return nil, NotImplementedError{Method: "Chats.listCompanyChats"}
}

func (s *ChatsServiceStub) ListCompanyChatsAll(ctx context.Context, params *ListCompanyChatsParams) ([]Chat, error) {
	return nil, NotImplementedError{Method: "Chats.listCompanyChatsAll"}
}

func (s *ChatsServiceStub) CreateChat(ctx context.Context, request ChatCreateRequest) (*CreateChatResponse, error) {
	return nil, NotImplementedError{Method: "Chats.createChat"}
}

func (s *ChatsServiceStub) RequestExport(ctx context.Context, request ExportRequest) (*ChatExport, error) {
	return nil, NotImplementedError{Method: "Chats.requestExport"}
}

func (s *ChatsServiceStub) CreateVideoRoomLink(ctx context.Context, request VideoRoomLinkCreateRequest) (*VideoRoomLink, error) {
	return nil, NotImplementedError{Method: "Chats.createVideoRoomLink"}
}

func (s *ChatsServiceStub) UpdateChat(ctx context.Context, id int32, request ChatUpdateRequest) (*Chat, error) {
	return nil, NotImplementedError{Method: "Chats.updateChat"}
}

func (s *ChatsServiceStub) ArchiveChat(ctx context.Context, id int32) error {
	return NotImplementedError{Method: "Chats.archiveChat"}
}

func (s *ChatsServiceStub) UpdateChatAvatar(ctx context.Context, id int32, image io.Reader) (*AvatarData, error) {
	return nil, NotImplementedError{Method: "Chats.updateChatAvatar"}
}

func (s *ChatsServiceStub) MarkChatRead(ctx context.Context, id int32) (*ChatReadPosition, error) {
	return nil, NotImplementedError{Method: "Chats.markChatRead"}
}

func (s *ChatsServiceStub) UnarchiveChat(ctx context.Context, id int32) error {
	return NotImplementedError{Method: "Chats.unarchiveChat"}
}

func (s *ChatsServiceStub) MarkChatUnread(ctx context.Context, id int32, request MarkChatUnreadRequest) error {
	return NotImplementedError{Method: "Chats.markChatUnread"}
}

func (s *ChatsServiceStub) DeleteChatAvatar(ctx context.Context, id int32) error {
	return NotImplementedError{Method: "Chats.deleteChatAvatar"}
}

type ChatsServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *ChatsServiceImpl) ListChats(ctx context.Context, params *ListChatsParams) (*ListChatsResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/chats", s.baseURL))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.Sort != nil {
		q.Set("sort", string(*params.Sort))
	}
	if params != nil && params.Order != nil {
		q.Set("order", string(*params.Order))
	}
	if params != nil && params.Availability != nil {
		q.Set("availability", string(*params.Availability))
	}
	if params != nil && params.Archived != nil {
		q.Set("archived", fmt.Sprintf("%v", *params.Archived))
	}
	if params != nil && params.LastMessageAtAfter != nil {
		q.Set("last_message_at_after", params.LastMessageAtAfter.Format(time.RFC3339))
	}
	if params != nil && params.LastMessageAtBefore != nil {
		q.Set("last_message_at_before", params.LastMessageAtBefore.Format(time.RFC3339))
	}
	if params != nil && params.Personal != nil {
		q.Set("personal", fmt.Sprintf("%v", *params.Personal))
	}
	if params != nil && params.Unread != nil {
		q.Set("unread", fmt.Sprintf("%v", *params.Unread))
	}
	if params != nil && params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params != nil && params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListChatsResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ChatsServiceImpl) ListChatsAll(ctx context.Context, params *ListChatsParams) ([]Chat, error) {
	if params == nil {
		params = &ListChatsParams{}
	}
	var items []Chat
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.ListChats(ctx, params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		if result.Meta.Paginate.HasNext != nil {
			hasNext = *result.Meta.Paginate.HasNext
		}
	}
	return items, nil
}

func (s *ChatsServiceImpl) GetChat(ctx context.Context, id int32) (*Chat, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/chats/%v", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data Chat `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ChatsServiceImpl) DownloadExport(ctx context.Context, id int32) (string, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/chats/exports/%v", s.baseURL, id), nil)
	if err != nil {
		return "", err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusFound:
		location := resp.Header.Get("Location")
		if location == "" {
			return "", errors.New("missing Location header in redirect response")
		}
		return location, nil
	default:
		return "", errorFromResponse(resp)
	}
}

func (s *ChatsServiceImpl) ListCompanyChats(ctx context.Context, params *ListCompanyChatsParams) (*ListCompanyChatsResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/company/chats", s.baseURL))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.Activity != nil {
		q.Set("activity", string(*params.Activity))
	}
	if params != nil && params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params != nil && params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListCompanyChatsResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ChatsServiceImpl) ListCompanyChatsAll(ctx context.Context, params *ListCompanyChatsParams) ([]Chat, error) {
	if params == nil {
		params = &ListCompanyChatsParams{}
	}
	var items []Chat
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.ListCompanyChats(ctx, params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		if result.Meta.Paginate.HasNext != nil {
			hasNext = *result.Meta.Paginate.HasNext
		}
	}
	return items, nil
}

func (s *ChatsServiceImpl) CreateChat(ctx context.Context, request ChatCreateRequest) (*CreateChatResponse, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/chats", s.baseURL), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusCreated:
		var result CreateChatResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ChatsServiceImpl) RequestExport(ctx context.Context, request ExportRequest) (*ChatExport, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/chats/exports", s.baseURL), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Prefer", "return=representation")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusAccepted:
		var result struct {
			Data ChatExport `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ChatsServiceImpl) CreateVideoRoomLink(ctx context.Context, request VideoRoomLinkCreateRequest) (*VideoRoomLink, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/video_room_links", s.baseURL), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusCreated:
		var result struct {
			Data VideoRoomLink `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ChatsServiceImpl) UpdateChat(ctx context.Context, id int32, request ChatUpdateRequest) (*Chat, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/chats/%v", s.baseURL, id), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data Chat `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ChatsServiceImpl) ArchiveChat(ctx context.Context, id int32) error {
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/chats/%v/archive", s.baseURL, id), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *ChatsServiceImpl) UpdateChatAvatar(ctx context.Context, id int32, image io.Reader) (*AvatarData, error) {
	pr, pw := io.Pipe()
	writer := multipart.NewWriter(pw)
	go func() {
		defer pw.Close()
		defer writer.Close()
		part, err := writer.CreateFormFile("image", "upload")
		if err != nil {
			pw.CloseWithError(err)
			return
		}
		if _, err := io.Copy(part, image); err != nil {
			pw.CloseWithError(err)
			return
		}
	}()
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/chats/%v/avatar", s.baseURL, id), pr)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", writer.FormDataContentType())
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data AvatarData `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ChatsServiceImpl) MarkChatRead(ctx context.Context, id int32) (*ChatReadPosition, error) {
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/chats/%v/read", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data ChatReadPosition `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ChatsServiceImpl) UnarchiveChat(ctx context.Context, id int32) error {
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/chats/%v/unarchive", s.baseURL, id), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *ChatsServiceImpl) MarkChatUnread(ctx context.Context, id int32, request MarkChatUnreadRequest) error {
	body, err := json.Marshal(request)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/chats/%v/unread", s.baseURL, id), bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *ChatsServiceImpl) DeleteChatAvatar(ctx context.Context, id int32) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/chats/%v/avatar", s.baseURL, id), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

type MembersService interface {
	ListMembers(ctx context.Context, id int32, params *ListMembersParams) (*ListMembersResponse, error)
	ListMembersAll(ctx context.Context, id int32, params *ListMembersParams) ([]User, error)
	AddTags(ctx context.Context, id int32, groupTagIds []int32) error
	AddMembers(ctx context.Context, id int32, request AddMembersRequest) error
	UpdateMemberRole(ctx context.Context, id int32, userId int32, role ChatMemberRole) error
	RemoveTag(ctx context.Context, id int32, tagId int32) error
	LeaveChat(ctx context.Context, id int32) error
	RemoveMember(ctx context.Context, id int32, userId int32) error
}

type MembersServiceStub struct{}

func (s *MembersServiceStub) ListMembers(ctx context.Context, id int32, params *ListMembersParams) (*ListMembersResponse, error) {
	return nil, NotImplementedError{Method: "Members.listMembers"}
}

func (s *MembersServiceStub) ListMembersAll(ctx context.Context, id int32, params *ListMembersParams) ([]User, error) {
	return nil, NotImplementedError{Method: "Members.listMembersAll"}
}

func (s *MembersServiceStub) AddTags(ctx context.Context, id int32, groupTagIds []int32) error {
	return NotImplementedError{Method: "Members.addTags"}
}

func (s *MembersServiceStub) AddMembers(ctx context.Context, id int32, request AddMembersRequest) error {
	return NotImplementedError{Method: "Members.addMembers"}
}

func (s *MembersServiceStub) UpdateMemberRole(ctx context.Context, id int32, userId int32, role ChatMemberRole) error {
	return NotImplementedError{Method: "Members.updateMemberRole"}
}

func (s *MembersServiceStub) RemoveTag(ctx context.Context, id int32, tagId int32) error {
	return NotImplementedError{Method: "Members.removeTag"}
}

func (s *MembersServiceStub) LeaveChat(ctx context.Context, id int32) error {
	return NotImplementedError{Method: "Members.leaveChat"}
}

func (s *MembersServiceStub) RemoveMember(ctx context.Context, id int32, userId int32) error {
	return NotImplementedError{Method: "Members.removeMember"}
}

type MembersServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *MembersServiceImpl) ListMembers(ctx context.Context, id int32, params *ListMembersParams) (*ListMembersResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/chats/%v/members", s.baseURL, id))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.Role != nil {
		q.Set("role", string(*params.Role))
	}
	if params != nil && params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params != nil && params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListMembersResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *MembersServiceImpl) ListMembersAll(ctx context.Context, id int32, params *ListMembersParams) ([]User, error) {
	if params == nil {
		params = &ListMembersParams{}
	}
	var items []User
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.ListMembers(ctx, id, params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		if result.Meta.Paginate.HasNext != nil {
			hasNext = *result.Meta.Paginate.HasNext
		}
	}
	return items, nil
}

func (s *MembersServiceImpl) AddTags(ctx context.Context, id int32, groupTagIds []int32) error {
	body, err := json.Marshal(map[string]any{"group_tag_ids": groupTagIds})
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/chats/%v/group_tags", s.baseURL, id), bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *MembersServiceImpl) AddMembers(ctx context.Context, id int32, request AddMembersRequest) error {
	body, err := json.Marshal(request)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/chats/%v/members", s.baseURL, id), bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *MembersServiceImpl) UpdateMemberRole(ctx context.Context, id int32, userId int32, role ChatMemberRole) error {
	body, err := json.Marshal(map[string]any{"role": role})
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/chats/%v/members/%v", s.baseURL, id, userId), bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *MembersServiceImpl) RemoveTag(ctx context.Context, id int32, tagId int32) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/chats/%v/group_tags/%v", s.baseURL, id, tagId), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *MembersServiceImpl) LeaveChat(ctx context.Context, id int32) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/chats/%v/leave", s.baseURL, id), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *MembersServiceImpl) RemoveMember(ctx context.Context, id int32, userId int32) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/chats/%v/members/%v", s.baseURL, id, userId), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

type MessagesService interface {
	ListPinnedMessages(ctx context.Context, id int32, params *ListPinnedMessagesParams) (*ListPinnedMessagesResponse, error)
	ListPinnedMessagesAll(ctx context.Context, id int32, params *ListPinnedMessagesParams) ([]Message, error)
	GetMessageHistory(ctx context.Context, id int32) (*GetMessageHistoryResponse, error)
	ListChatMessages(ctx context.Context, params ListChatMessagesParams) (*ListChatMessagesResponse, error)
	ListChatMessagesAll(ctx context.Context, params *ListChatMessagesParams) ([]Message, error)
	GetMessage(ctx context.Context, id int32) (*Message, error)
	CreateMessage(ctx context.Context, request MessageCreateRequest) (*Message, error)
	Unfurl(ctx context.Context, id int32, request LinkPreviewsRequest) error
	PinMessage(ctx context.Context, id int32) error
	UpdateMessage(ctx context.Context, id int32, request MessageUpdateRequest) (*Message, error)
	DeleteMessage(ctx context.Context, id int32) error
	UnpinMessage(ctx context.Context, id int32) error
}

type MessagesServiceStub struct{}

func (s *MessagesServiceStub) ListPinnedMessages(ctx context.Context, id int32, params *ListPinnedMessagesParams) (*ListPinnedMessagesResponse, error) {
	return nil, NotImplementedError{Method: "Messages.listPinnedMessages"}
}

func (s *MessagesServiceStub) ListPinnedMessagesAll(ctx context.Context, id int32, params *ListPinnedMessagesParams) ([]Message, error) {
	return nil, NotImplementedError{Method: "Messages.listPinnedMessagesAll"}
}

func (s *MessagesServiceStub) GetMessageHistory(ctx context.Context, id int32) (*GetMessageHistoryResponse, error) {
	return nil, NotImplementedError{Method: "Messages.getMessageHistory"}
}

func (s *MessagesServiceStub) ListChatMessages(ctx context.Context, params ListChatMessagesParams) (*ListChatMessagesResponse, error) {
	return nil, NotImplementedError{Method: "Messages.listChatMessages"}
}

func (s *MessagesServiceStub) ListChatMessagesAll(ctx context.Context, params *ListChatMessagesParams) ([]Message, error) {
	return nil, NotImplementedError{Method: "Messages.listChatMessagesAll"}
}

func (s *MessagesServiceStub) GetMessage(ctx context.Context, id int32) (*Message, error) {
	return nil, NotImplementedError{Method: "Messages.getMessage"}
}

func (s *MessagesServiceStub) CreateMessage(ctx context.Context, request MessageCreateRequest) (*Message, error) {
	return nil, NotImplementedError{Method: "Messages.createMessage"}
}

func (s *MessagesServiceStub) Unfurl(ctx context.Context, id int32, request LinkPreviewsRequest) error {
	return NotImplementedError{Method: "Messages.unfurl"}
}

func (s *MessagesServiceStub) PinMessage(ctx context.Context, id int32) error {
	return NotImplementedError{Method: "Messages.pinMessage"}
}

func (s *MessagesServiceStub) UpdateMessage(ctx context.Context, id int32, request MessageUpdateRequest) (*Message, error) {
	return nil, NotImplementedError{Method: "Messages.updateMessage"}
}

func (s *MessagesServiceStub) DeleteMessage(ctx context.Context, id int32) error {
	return NotImplementedError{Method: "Messages.deleteMessage"}
}

func (s *MessagesServiceStub) UnpinMessage(ctx context.Context, id int32) error {
	return NotImplementedError{Method: "Messages.unpinMessage"}
}

type MessagesServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *MessagesServiceImpl) ListPinnedMessages(ctx context.Context, id int32, params *ListPinnedMessagesParams) (*ListPinnedMessagesResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/chats/%v/pinned_messages", s.baseURL, id))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params != nil && params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListPinnedMessagesResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *MessagesServiceImpl) ListPinnedMessagesAll(ctx context.Context, id int32, params *ListPinnedMessagesParams) ([]Message, error) {
	if params == nil {
		params = &ListPinnedMessagesParams{}
	}
	var items []Message
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.ListPinnedMessages(ctx, id, params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		if result.Meta.Paginate.HasNext != nil {
			hasNext = *result.Meta.Paginate.HasNext
		}
	}
	return items, nil
}

func (s *MessagesServiceImpl) GetMessageHistory(ctx context.Context, id int32) (*GetMessageHistoryResponse, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/company/messages/%v/history", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result GetMessageHistoryResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *MessagesServiceImpl) ListChatMessages(ctx context.Context, params ListChatMessagesParams) (*ListChatMessagesResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/messages", s.baseURL))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	q.Set("chat_id", fmt.Sprintf("%v", params.ChatID))
	if params.Sort != nil {
		q.Set("sort", string(*params.Sort))
	}
	if params.Order != nil {
		q.Set("order", string(*params.Order))
	}
	if params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	if params.AfterMessageID != nil {
		q.Set("after_message_id", fmt.Sprintf("%v", *params.AfterMessageID))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListChatMessagesResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *MessagesServiceImpl) ListChatMessagesAll(ctx context.Context, params *ListChatMessagesParams) ([]Message, error) {
	if params == nil {
		params = &ListChatMessagesParams{}
	}
	var items []Message
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.ListChatMessages(ctx, *params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		if result.Meta.Paginate.HasNext != nil {
			hasNext = *result.Meta.Paginate.HasNext
		}
	}
	return items, nil
}

func (s *MessagesServiceImpl) GetMessage(ctx context.Context, id int32) (*Message, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/messages/%v", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data Message `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *MessagesServiceImpl) CreateMessage(ctx context.Context, request MessageCreateRequest) (*Message, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/messages", s.baseURL), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusCreated:
		var result struct {
			Data Message `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *MessagesServiceImpl) Unfurl(ctx context.Context, id int32, request LinkPreviewsRequest) error {
	body, err := json.Marshal(request)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/messages/%v/link_previews", s.baseURL, id), bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *MessagesServiceImpl) PinMessage(ctx context.Context, id int32) error {
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/messages/%v/pin", s.baseURL, id), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *MessagesServiceImpl) UpdateMessage(ctx context.Context, id int32, request MessageUpdateRequest) (*Message, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/messages/%v", s.baseURL, id), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data Message `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *MessagesServiceImpl) DeleteMessage(ctx context.Context, id int32) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/messages/%v", s.baseURL, id), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *MessagesServiceImpl) UnpinMessage(ctx context.Context, id int32) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/messages/%v/pin", s.baseURL, id), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

type CompanyService interface {
	GetCompany(ctx context.Context) (*Company, error)
	GetInviteLink(ctx context.Context) (*InviteLink, error)
	ReissueInviteLink(ctx context.Context) (*InviteLink, error)
	UpdateCompany(ctx context.Context, request CompanyUpdateRequest) (*Company, error)
}

type CompanyServiceStub struct{}

func (s *CompanyServiceStub) GetCompany(ctx context.Context) (*Company, error) {
	return nil, NotImplementedError{Method: "Company.getCompany"}
}

func (s *CompanyServiceStub) GetInviteLink(ctx context.Context) (*InviteLink, error) {
	return nil, NotImplementedError{Method: "Company.getInviteLink"}
}

func (s *CompanyServiceStub) ReissueInviteLink(ctx context.Context) (*InviteLink, error) {
	return nil, NotImplementedError{Method: "Company.reissueInviteLink"}
}

func (s *CompanyServiceStub) UpdateCompany(ctx context.Context, request CompanyUpdateRequest) (*Company, error) {
	return nil, NotImplementedError{Method: "Company.updateCompany"}
}

type CompanyServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *CompanyServiceImpl) GetCompany(ctx context.Context) (*Company, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/company", s.baseURL), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data Company `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *CompanyServiceImpl) GetInviteLink(ctx context.Context) (*InviteLink, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/company/invite_link", s.baseURL), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data InviteLink `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *CompanyServiceImpl) ReissueInviteLink(ctx context.Context) (*InviteLink, error) {
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/company/invite_link", s.baseURL), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data InviteLink `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *CompanyServiceImpl) UpdateCompany(ctx context.Context, request CompanyUpdateRequest) (*Company, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/company", s.baseURL), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data Company `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

type CustomPropertiesService interface {
	ListProperties(ctx context.Context, params ListPropertiesParams) (*ListPropertiesResponse, error)
}

type CustomPropertiesServiceStub struct{}

func (s *CustomPropertiesServiceStub) ListProperties(ctx context.Context, params ListPropertiesParams) (*ListPropertiesResponse, error) {
	return nil, NotImplementedError{Method: "Custom Properties.listProperties"}
}

type CustomPropertiesServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *CustomPropertiesServiceImpl) ListProperties(ctx context.Context, params ListPropertiesParams) (*ListPropertiesResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/custom_properties", s.baseURL))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	q.Set("entity_type", string(params.EntityType))
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListPropertiesResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

type FilesService interface {
	DownloadFile(ctx context.Context, id int32, params *DownloadFileParams) ([]byte, error)
	UploadFile(ctx context.Context, directUrl string, request FileUploadRequest) error
	GetUploadParams(ctx context.Context) (*UploadParams, error)
}

type FilesServiceStub struct{}

func (s *FilesServiceStub) DownloadFile(ctx context.Context, id int32, params *DownloadFileParams) ([]byte, error) {
	return nil, NotImplementedError{Method: "Files.downloadFile"}
}

func (s *FilesServiceStub) UploadFile(ctx context.Context, directUrl string, request FileUploadRequest) error {
	return NotImplementedError{Method: "Files.uploadFile"}
}

func (s *FilesServiceStub) GetUploadParams(ctx context.Context) (*UploadParams, error) {
	return nil, NotImplementedError{Method: "Files.getUploadParams"}
}

type FilesServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *FilesServiceImpl) DownloadFile(ctx context.Context, id int32, params *DownloadFileParams) ([]byte, error) {
	u, err := url.Parse(fmt.Sprintf("%s/files/%v", s.baseURL, id))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.Target != nil {
		q.Set("target", string(*params.Target))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		body, err := io.ReadAll(resp.Body)
		if err != nil {
			return nil, err
		}
		return body, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *FilesServiceImpl) UploadFile(ctx context.Context, directUrl string, request FileUploadRequest) error {
	pr, pw := io.Pipe()
	writer := multipart.NewWriter(pw)
	go func() {
		defer pw.Close()
		defer writer.Close()
		if request.ACL != nil {
			writer.WriteField("acl", fmt.Sprintf("%v", *request.ACL))
		}
		if request.Bucket != nil {
			writer.WriteField("bucket", fmt.Sprintf("%v", *request.Bucket))
		}
		writer.WriteField("Content-Disposition", fmt.Sprintf("%v", request.ContentDisposition))
		writer.WriteField("policy", fmt.Sprintf("%v", request.Policy))
		writer.WriteField("x-amz-credential", fmt.Sprintf("%v", request.XAMZCredential))
		writer.WriteField("x-amz-algorithm", fmt.Sprintf("%v", request.XAMZAlgorithm))
		writer.WriteField("x-amz-date", fmt.Sprintf("%v", request.XAMZDate))
		writer.WriteField("x-amz-signature", fmt.Sprintf("%v", request.XAMZSignature))
		writer.WriteField("key", fmt.Sprintf("%v", request.Key))
		part, err := writer.CreateFormFile("file", "upload")
		if err != nil {
			pw.CloseWithError(err)
			return
		}
		if _, err := io.Copy(part, request.File); err != nil {
			pw.CloseWithError(err)
			return
		}
	}()
	req, err := http.NewRequestWithContext(ctx, "POST", directUrl, pr)
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", writer.FormDataContentType())
	resp, err := doWithRetry(http.DefaultClient, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *FilesServiceImpl) GetUploadParams(ctx context.Context) (*UploadParams, error) {
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/uploads", s.baseURL), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusCreated:
		var result UploadParams
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

type DraftsService interface {
	ListDrafts(ctx context.Context, params *ListDraftsParams) (*ListDraftsResponse, error)
	ListDraftsAll(ctx context.Context, params *ListDraftsParams) ([]Draft, error)
	GetDraft(ctx context.Context, id int32) (*Draft, error)
	CreateDraft(ctx context.Context, request DraftCreateRequest) (*Draft, error)
	UpdateDraft(ctx context.Context, id int32, request DraftUpdateRequest) (*Draft, error)
	DeleteDraft(ctx context.Context, id int32) error
}

type DraftsServiceStub struct{}

func (s *DraftsServiceStub) ListDrafts(ctx context.Context, params *ListDraftsParams) (*ListDraftsResponse, error) {
	return nil, NotImplementedError{Method: "Drafts.listDrafts"}
}

func (s *DraftsServiceStub) ListDraftsAll(ctx context.Context, params *ListDraftsParams) ([]Draft, error) {
	return nil, NotImplementedError{Method: "Drafts.listDraftsAll"}
}

func (s *DraftsServiceStub) GetDraft(ctx context.Context, id int32) (*Draft, error) {
	return nil, NotImplementedError{Method: "Drafts.getDraft"}
}

func (s *DraftsServiceStub) CreateDraft(ctx context.Context, request DraftCreateRequest) (*Draft, error) {
	return nil, NotImplementedError{Method: "Drafts.createDraft"}
}

func (s *DraftsServiceStub) UpdateDraft(ctx context.Context, id int32, request DraftUpdateRequest) (*Draft, error) {
	return nil, NotImplementedError{Method: "Drafts.updateDraft"}
}

func (s *DraftsServiceStub) DeleteDraft(ctx context.Context, id int32) error {
	return NotImplementedError{Method: "Drafts.deleteDraft"}
}

type DraftsServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *DraftsServiceImpl) ListDrafts(ctx context.Context, params *ListDraftsParams) (*ListDraftsResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/drafts", s.baseURL))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.Type != nil {
		q.Set("type", string(*params.Type))
	}
	if params != nil && params.EntityType != nil {
		q.Set("entity_type", string(*params.EntityType))
	}
	if params != nil && params.EntityID != nil {
		q.Set("entity_id", fmt.Sprintf("%v", *params.EntityID))
	}
	if params != nil && params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params != nil && params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListDraftsResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *DraftsServiceImpl) ListDraftsAll(ctx context.Context, params *ListDraftsParams) ([]Draft, error) {
	if params == nil {
		params = &ListDraftsParams{}
	}
	var items []Draft
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.ListDrafts(ctx, params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		if result.Meta.Paginate.HasNext != nil {
			hasNext = *result.Meta.Paginate.HasNext
		}
	}
	return items, nil
}

func (s *DraftsServiceImpl) GetDraft(ctx context.Context, id int32) (*Draft, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/drafts/%v", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data Draft `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *DraftsServiceImpl) CreateDraft(ctx context.Context, request DraftCreateRequest) (*Draft, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/drafts", s.baseURL), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusCreated:
		var result struct {
			Data Draft `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *DraftsServiceImpl) UpdateDraft(ctx context.Context, id int32, request DraftUpdateRequest) (*Draft, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/drafts/%v", s.baseURL, id), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data Draft `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *DraftsServiceImpl) DeleteDraft(ctx context.Context, id int32) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/drafts/%v", s.baseURL, id), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

type GroupTagsService interface {
	ListTags(ctx context.Context, params *ListTagsParams) (*ListTagsResponse, error)
	ListTagsAll(ctx context.Context, params *ListTagsParams) ([]GroupTag, error)
	GetTag(ctx context.Context, id int32) (*GroupTag, error)
	GetTagUsers(ctx context.Context, id int32, params *GetTagUsersParams) (*GetTagUsersResponse, error)
	GetTagUsersAll(ctx context.Context, id int32, params *GetTagUsersParams) ([]User, error)
	CreateTag(ctx context.Context, request GroupTagRequest) (*GroupTag, error)
	UpdateTag(ctx context.Context, id int32, request GroupTagRequest) (*GroupTag, error)
	DeleteTag(ctx context.Context, id int32) error
}

type GroupTagsServiceStub struct{}

func (s *GroupTagsServiceStub) ListTags(ctx context.Context, params *ListTagsParams) (*ListTagsResponse, error) {
	return nil, NotImplementedError{Method: "Group tags.listTags"}
}

func (s *GroupTagsServiceStub) ListTagsAll(ctx context.Context, params *ListTagsParams) ([]GroupTag, error) {
	return nil, NotImplementedError{Method: "Group tags.listTagsAll"}
}

func (s *GroupTagsServiceStub) GetTag(ctx context.Context, id int32) (*GroupTag, error) {
	return nil, NotImplementedError{Method: "Group tags.getTag"}
}

func (s *GroupTagsServiceStub) GetTagUsers(ctx context.Context, id int32, params *GetTagUsersParams) (*GetTagUsersResponse, error) {
	return nil, NotImplementedError{Method: "Group tags.getTagUsers"}
}

func (s *GroupTagsServiceStub) GetTagUsersAll(ctx context.Context, id int32, params *GetTagUsersParams) ([]User, error) {
	return nil, NotImplementedError{Method: "Group tags.getTagUsersAll"}
}

func (s *GroupTagsServiceStub) CreateTag(ctx context.Context, request GroupTagRequest) (*GroupTag, error) {
	return nil, NotImplementedError{Method: "Group tags.createTag"}
}

func (s *GroupTagsServiceStub) UpdateTag(ctx context.Context, id int32, request GroupTagRequest) (*GroupTag, error) {
	return nil, NotImplementedError{Method: "Group tags.updateTag"}
}

func (s *GroupTagsServiceStub) DeleteTag(ctx context.Context, id int32) error {
	return NotImplementedError{Method: "Group tags.deleteTag"}
}

type GroupTagsServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *GroupTagsServiceImpl) ListTags(ctx context.Context, params *ListTagsParams) (*ListTagsResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/group_tags", s.baseURL))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil {
		for _, v := range params.Names {
			q.Add("names[]", fmt.Sprintf("%v", v))
		}
	}
	if params != nil && params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params != nil && params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListTagsResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *GroupTagsServiceImpl) ListTagsAll(ctx context.Context, params *ListTagsParams) ([]GroupTag, error) {
	if params == nil {
		params = &ListTagsParams{}
	}
	var items []GroupTag
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.ListTags(ctx, params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		if result.Meta.Paginate.HasNext != nil {
			hasNext = *result.Meta.Paginate.HasNext
		}
	}
	return items, nil
}

func (s *GroupTagsServiceImpl) GetTag(ctx context.Context, id int32) (*GroupTag, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/group_tags/%v", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data GroupTag `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *GroupTagsServiceImpl) GetTagUsers(ctx context.Context, id int32, params *GetTagUsersParams) (*GetTagUsersResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/group_tags/%v/users", s.baseURL, id))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params != nil && params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result GetTagUsersResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *GroupTagsServiceImpl) GetTagUsersAll(ctx context.Context, id int32, params *GetTagUsersParams) ([]User, error) {
	if params == nil {
		params = &GetTagUsersParams{}
	}
	var items []User
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.GetTagUsers(ctx, id, params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		if result.Meta.Paginate.HasNext != nil {
			hasNext = *result.Meta.Paginate.HasNext
		}
	}
	return items, nil
}

func (s *GroupTagsServiceImpl) CreateTag(ctx context.Context, request GroupTagRequest) (*GroupTag, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/group_tags", s.baseURL), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusCreated:
		var result struct {
			Data GroupTag `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *GroupTagsServiceImpl) UpdateTag(ctx context.Context, id int32, request GroupTagRequest) (*GroupTag, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/group_tags/%v", s.baseURL, id), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data GroupTag `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *GroupTagsServiceImpl) DeleteTag(ctx context.Context, id int32) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/group_tags/%v", s.baseURL, id), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

type ImportantMessagesService interface {
	ListImportantMessages(ctx context.Context, params *ListImportantMessagesParams) (*ListImportantMessagesResponse, error)
	ListImportantMessagesAll(ctx context.Context, params *ListImportantMessagesParams) ([]Message, error)
	AddMessageToImportant(ctx context.Context, messageId int32) error
	RemoveMessageFromImportant(ctx context.Context, id int32) error
}

type ImportantMessagesServiceStub struct{}

func (s *ImportantMessagesServiceStub) ListImportantMessages(ctx context.Context, params *ListImportantMessagesParams) (*ListImportantMessagesResponse, error) {
	return nil, NotImplementedError{Method: "Important messages.listImportantMessages"}
}

func (s *ImportantMessagesServiceStub) ListImportantMessagesAll(ctx context.Context, params *ListImportantMessagesParams) ([]Message, error) {
	return nil, NotImplementedError{Method: "Important messages.listImportantMessagesAll"}
}

func (s *ImportantMessagesServiceStub) AddMessageToImportant(ctx context.Context, messageId int32) error {
	return NotImplementedError{Method: "Important messages.addMessageToImportant"}
}

func (s *ImportantMessagesServiceStub) RemoveMessageFromImportant(ctx context.Context, id int32) error {
	return NotImplementedError{Method: "Important messages.removeMessageFromImportant"}
}

type ImportantMessagesServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *ImportantMessagesServiceImpl) ListImportantMessages(ctx context.Context, params *ListImportantMessagesParams) (*ListImportantMessagesResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/important_messages", s.baseURL))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params != nil && params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListImportantMessagesResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ImportantMessagesServiceImpl) ListImportantMessagesAll(ctx context.Context, params *ListImportantMessagesParams) ([]Message, error) {
	if params == nil {
		params = &ListImportantMessagesParams{}
	}
	var items []Message
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.ListImportantMessages(ctx, params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		if result.Meta.Paginate.HasNext != nil {
			hasNext = *result.Meta.Paginate.HasNext
		}
	}
	return items, nil
}

func (s *ImportantMessagesServiceImpl) AddMessageToImportant(ctx context.Context, messageId int32) error {
	body, err := json.Marshal(map[string]any{"message_id": messageId})
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/important_messages", s.baseURL), bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *ImportantMessagesServiceImpl) RemoveMessageFromImportant(ctx context.Context, id int32) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/important_messages/%v", s.baseURL, id), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

type ReactionsService interface {
	ListReactions(ctx context.Context, id int32, params *ListReactionsParams) (*ListReactionsResponse, error)
	ListReactionsAll(ctx context.Context, id int32, params *ListReactionsParams) ([]Reaction, error)
	AddReaction(ctx context.Context, id int32, request ReactionRequest) (*Reaction, error)
	RemoveReaction(ctx context.Context, id int32, params *RemoveReactionParams) error
}

type ReactionsServiceStub struct{}

func (s *ReactionsServiceStub) ListReactions(ctx context.Context, id int32, params *ListReactionsParams) (*ListReactionsResponse, error) {
	return nil, NotImplementedError{Method: "Reactions.listReactions"}
}

func (s *ReactionsServiceStub) ListReactionsAll(ctx context.Context, id int32, params *ListReactionsParams) ([]Reaction, error) {
	return nil, NotImplementedError{Method: "Reactions.listReactionsAll"}
}

func (s *ReactionsServiceStub) AddReaction(ctx context.Context, id int32, request ReactionRequest) (*Reaction, error) {
	return nil, NotImplementedError{Method: "Reactions.addReaction"}
}

func (s *ReactionsServiceStub) RemoveReaction(ctx context.Context, id int32, params *RemoveReactionParams) error {
	return NotImplementedError{Method: "Reactions.removeReaction"}
}

type ReactionsServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *ReactionsServiceImpl) ListReactions(ctx context.Context, id int32, params *ListReactionsParams) (*ListReactionsResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/messages/%v/reactions", s.baseURL, id))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params != nil && params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListReactionsResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ReactionsServiceImpl) ListReactionsAll(ctx context.Context, id int32, params *ListReactionsParams) ([]Reaction, error) {
	if params == nil {
		params = &ListReactionsParams{}
	}
	var items []Reaction
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.ListReactions(ctx, id, params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		if result.Meta.Paginate.HasNext != nil {
			hasNext = *result.Meta.Paginate.HasNext
		}
	}
	return items, nil
}

func (s *ReactionsServiceImpl) AddReaction(ctx context.Context, id int32, request ReactionRequest) (*Reaction, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/messages/%v/reactions", s.baseURL, id), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusCreated:
		var result Reaction
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ReactionsServiceImpl) RemoveReaction(ctx context.Context, id int32, params *RemoveReactionParams) error {
	u, err := url.Parse(fmt.Sprintf("%s/messages/%v/reactions", s.baseURL, id))
	if err != nil {
		return err
	}
	q := u.Query()
	if params != nil && params.Code != nil {
		q.Set("code", fmt.Sprintf("%v", *params.Code))
	}
	if params != nil && params.Name != nil {
		q.Set("name", fmt.Sprintf("%v", *params.Name))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "DELETE", u.String(), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

type ReadMembersService interface {
	ListReadMembers(ctx context.Context, id int32, params *ListReadMembersParams) (*ListReadMembersResponse, error)
	ListReadMembersAll(ctx context.Context, id int32, params *ListReadMembersParams) ([]int32, error)
}

type ReadMembersServiceStub struct{}

func (s *ReadMembersServiceStub) ListReadMembers(ctx context.Context, id int32, params *ListReadMembersParams) (*ListReadMembersResponse, error) {
	return nil, NotImplementedError{Method: "Read members.listReadMembers"}
}

func (s *ReadMembersServiceStub) ListReadMembersAll(ctx context.Context, id int32, params *ListReadMembersParams) ([]int32, error) {
	return nil, NotImplementedError{Method: "Read members.listReadMembersAll"}
}

type ReadMembersServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *ReadMembersServiceImpl) ListReadMembers(ctx context.Context, id int32, params *ListReadMembersParams) (*ListReadMembersResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/messages/%v/read_member_ids", s.baseURL, id))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params != nil && params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListReadMembersResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ReadMembersServiceImpl) ListReadMembersAll(ctx context.Context, id int32, params *ListReadMembersParams) ([]int32, error) {
	if params == nil {
		params = &ListReadMembersParams{}
	}
	var items []int32
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.ListReadMembers(ctx, id, params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		if result.Meta.Paginate.HasNext != nil {
			hasNext = *result.Meta.Paginate.HasNext
		}
	}
	return items, nil
}

type ThreadsService interface {
	ListThreads(ctx context.Context, params *ListThreadsParams) (*ListThreadsResponse, error)
	ListThreadsAll(ctx context.Context, params *ListThreadsParams) ([]Thread, error)
	GetThread(ctx context.Context, id int32) (*Thread, error)
	CreateThread(ctx context.Context, id int32) (*Thread, error)
	CreateStandaloneThread(ctx context.Context) (*Thread, error)
}

type ThreadsServiceStub struct{}

func (s *ThreadsServiceStub) ListThreads(ctx context.Context, params *ListThreadsParams) (*ListThreadsResponse, error) {
	return nil, NotImplementedError{Method: "Threads.listThreads"}
}

func (s *ThreadsServiceStub) ListThreadsAll(ctx context.Context, params *ListThreadsParams) ([]Thread, error) {
	return nil, NotImplementedError{Method: "Threads.listThreadsAll"}
}

func (s *ThreadsServiceStub) GetThread(ctx context.Context, id int32) (*Thread, error) {
	return nil, NotImplementedError{Method: "Threads.getThread"}
}

func (s *ThreadsServiceStub) CreateThread(ctx context.Context, id int32) (*Thread, error) {
	return nil, NotImplementedError{Method: "Threads.createThread"}
}

func (s *ThreadsServiceStub) CreateStandaloneThread(ctx context.Context) (*Thread, error) {
	return nil, NotImplementedError{Method: "Threads.createStandaloneThread"}
}

type ThreadsServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *ThreadsServiceImpl) ListThreads(ctx context.Context, params *ListThreadsParams) (*ListThreadsResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/threads", s.baseURL))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.LastMessageAtAfter != nil {
		q.Set("last_message_at_after", params.LastMessageAtAfter.Format(time.RFC3339))
	}
	if params != nil && params.LastMessageAtBefore != nil {
		q.Set("last_message_at_before", params.LastMessageAtBefore.Format(time.RFC3339))
	}
	if params != nil && params.Unread != nil {
		q.Set("unread", fmt.Sprintf("%v", *params.Unread))
	}
	if params != nil && params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params != nil && params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListThreadsResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ThreadsServiceImpl) ListThreadsAll(ctx context.Context, params *ListThreadsParams) ([]Thread, error) {
	if params == nil {
		params = &ListThreadsParams{}
	}
	var items []Thread
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.ListThreads(ctx, params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		if result.Meta.Paginate.HasNext != nil {
			hasNext = *result.Meta.Paginate.HasNext
		}
	}
	return items, nil
}

func (s *ThreadsServiceImpl) GetThread(ctx context.Context, id int32) (*Thread, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/threads/%v", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data Thread `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ThreadsServiceImpl) CreateThread(ctx context.Context, id int32) (*Thread, error) {
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/messages/%v/thread", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusCreated:
		var result struct {
			Data Thread `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ThreadsServiceImpl) CreateStandaloneThread(ctx context.Context) (*Thread, error) {
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/threads", s.baseURL), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusCreated:
		var result struct {
			Data Thread `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

type OAuthService interface {
	GetTokenInfo(ctx context.Context) (*AccessTokenInfo, error)
	RevokeToken(ctx context.Context, request OAuthRevokeRequest) error
	ExchangeToken(ctx context.Context, request OAuthTokenRequest) (*OAuthToken, error)
}

type OAuthServiceStub struct{}

func (s *OAuthServiceStub) GetTokenInfo(ctx context.Context) (*AccessTokenInfo, error) {
	return nil, NotImplementedError{Method: "OAuth.getTokenInfo"}
}

func (s *OAuthServiceStub) RevokeToken(ctx context.Context, request OAuthRevokeRequest) error {
	return NotImplementedError{Method: "OAuth.revokeToken"}
}

func (s *OAuthServiceStub) ExchangeToken(ctx context.Context, request OAuthTokenRequest) (*OAuthToken, error) {
	return nil, NotImplementedError{Method: "OAuth.exchangeToken"}
}

type OAuthServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *OAuthServiceImpl) GetTokenInfo(ctx context.Context) (*AccessTokenInfo, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/oauth/token/info", s.baseURL), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data AccessTokenInfo `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *OAuthServiceImpl) RevokeToken(ctx context.Context, request OAuthRevokeRequest) error {
	form, err := formValues(request)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/oauth/revoke", s.baseURL), strings.NewReader(form.Encode()))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *OAuthServiceImpl) ExchangeToken(ctx context.Context, request OAuthTokenRequest) (*OAuthToken, error) {
	form, err := formValues(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/oauth/token", s.baseURL), strings.NewReader(form.Encode()))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := doWithRetry(http.DefaultClient, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result OAuthToken
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

type ProfileService interface {
	GetProfile(ctx context.Context) (*User, error)
	GetStatus(ctx context.Context) (*UserStatus, error)
	UpdateProfile(ctx context.Context, request ProfileUpdateRequest) (*User, error)
	UpdateProfileAvatar(ctx context.Context, image io.Reader) (*AvatarData, error)
	UpdateStatus(ctx context.Context, request StatusUpdateRequest) (*UserStatus, error)
	DeleteProfileAvatar(ctx context.Context) error
	DeleteStatus(ctx context.Context) error
	GetTokenInfo(ctx context.Context) (*AccessTokenInfo, error)
}

type ProfileServiceStub struct{}

func (s *ProfileServiceStub) GetProfile(ctx context.Context) (*User, error) {
	return nil, NotImplementedError{Method: "Profile.getProfile"}
}

func (s *ProfileServiceStub) GetStatus(ctx context.Context) (*UserStatus, error) {
	return nil, NotImplementedError{Method: "Profile.getStatus"}
}

func (s *ProfileServiceStub) UpdateProfile(ctx context.Context, request ProfileUpdateRequest) (*User, error) {
	return nil, NotImplementedError{Method: "Profile.updateProfile"}
}

func (s *ProfileServiceStub) UpdateProfileAvatar(ctx context.Context, image io.Reader) (*AvatarData, error) {
	return nil, NotImplementedError{Method: "Profile.updateProfileAvatar"}
}

func (s *ProfileServiceStub) UpdateStatus(ctx context.Context, request StatusUpdateRequest) (*UserStatus, error) {
	return nil, NotImplementedError{Method: "Profile.updateStatus"}
}

func (s *ProfileServiceStub) DeleteProfileAvatar(ctx context.Context) error {
	return NotImplementedError{Method: "Profile.deleteProfileAvatar"}
}

func (s *ProfileServiceStub) DeleteStatus(ctx context.Context) error {
	return NotImplementedError{Method: "Profile.deleteStatus"}
}

func (s *ProfileServiceStub) GetTokenInfo(ctx context.Context) (*AccessTokenInfo, error) {
	return nil, NotImplementedError{Method: "Profile.getTokenInfo"}
}

type ProfileServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *ProfileServiceImpl) GetProfile(ctx context.Context) (*User, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/profile", s.baseURL), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data User `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ProfileServiceImpl) GetStatus(ctx context.Context) (*UserStatus, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/profile/status", s.baseURL), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data UserStatus `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ProfileServiceImpl) UpdateProfile(ctx context.Context, request ProfileUpdateRequest) (*User, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/profile", s.baseURL), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data User `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ProfileServiceImpl) UpdateProfileAvatar(ctx context.Context, image io.Reader) (*AvatarData, error) {
	pr, pw := io.Pipe()
	writer := multipart.NewWriter(pw)
	go func() {
		defer pw.Close()
		defer writer.Close()
		part, err := writer.CreateFormFile("image", "upload")
		if err != nil {
			pw.CloseWithError(err)
			return
		}
		if _, err := io.Copy(part, image); err != nil {
			pw.CloseWithError(err)
			return
		}
	}()
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/profile/avatar", s.baseURL), pr)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", writer.FormDataContentType())
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data AvatarData `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ProfileServiceImpl) UpdateStatus(ctx context.Context, request StatusUpdateRequest) (*UserStatus, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/profile/status", s.baseURL), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data UserStatus `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ProfileServiceImpl) DeleteProfileAvatar(ctx context.Context) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/profile/avatar", s.baseURL), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *ProfileServiceImpl) DeleteStatus(ctx context.Context) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/profile/status", s.baseURL), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *ProfileServiceImpl) GetTokenInfo(ctx context.Context) (*AccessTokenInfo, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/oauth/token/info", s.baseURL), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data AccessTokenInfo `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

type SearchService interface {
	SearchChats(ctx context.Context, params *SearchChatsParams) (*SearchChatsResponse, error)
	SearchChatsAll(ctx context.Context, params *SearchChatsParams) ([]Chat, error)
	SearchMessages(ctx context.Context, params *SearchMessagesParams) (*SearchMessagesResponse, error)
	SearchMessagesAll(ctx context.Context, params *SearchMessagesParams) ([]Message, error)
	SearchUsers(ctx context.Context, params *SearchUsersParams) (*SearchUsersResponse, error)
	SearchUsersAll(ctx context.Context, params *SearchUsersParams) ([]User, error)
}

type SearchServiceStub struct{}

func (s *SearchServiceStub) SearchChats(ctx context.Context, params *SearchChatsParams) (*SearchChatsResponse, error) {
	return nil, NotImplementedError{Method: "Search.searchChats"}
}

func (s *SearchServiceStub) SearchChatsAll(ctx context.Context, params *SearchChatsParams) ([]Chat, error) {
	return nil, NotImplementedError{Method: "Search.searchChatsAll"}
}

func (s *SearchServiceStub) SearchMessages(ctx context.Context, params *SearchMessagesParams) (*SearchMessagesResponse, error) {
	return nil, NotImplementedError{Method: "Search.searchMessages"}
}

func (s *SearchServiceStub) SearchMessagesAll(ctx context.Context, params *SearchMessagesParams) ([]Message, error) {
	return nil, NotImplementedError{Method: "Search.searchMessagesAll"}
}

func (s *SearchServiceStub) SearchUsers(ctx context.Context, params *SearchUsersParams) (*SearchUsersResponse, error) {
	return nil, NotImplementedError{Method: "Search.searchUsers"}
}

func (s *SearchServiceStub) SearchUsersAll(ctx context.Context, params *SearchUsersParams) ([]User, error) {
	return nil, NotImplementedError{Method: "Search.searchUsersAll"}
}

type SearchServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *SearchServiceImpl) SearchChats(ctx context.Context, params *SearchChatsParams) (*SearchChatsResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/search/chats", s.baseURL))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.Query != nil {
		q.Set("query", fmt.Sprintf("%v", *params.Query))
	}
	if params != nil && params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params != nil && params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	if params != nil && params.Order != nil {
		q.Set("order", string(*params.Order))
	}
	if params != nil && params.CreatedFrom != nil {
		q.Set("created_from", params.CreatedFrom.Format(time.RFC3339))
	}
	if params != nil && params.CreatedTo != nil {
		q.Set("created_to", params.CreatedTo.Format(time.RFC3339))
	}
	if params != nil && params.Active != nil {
		q.Set("active", fmt.Sprintf("%v", *params.Active))
	}
	if params != nil && params.ChatSubtype != nil {
		q.Set("chat_subtype", string(*params.ChatSubtype))
	}
	if params != nil && params.Personal != nil {
		q.Set("personal", fmt.Sprintf("%v", *params.Personal))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result SearchChatsResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *SearchServiceImpl) SearchChatsAll(ctx context.Context, params *SearchChatsParams) ([]Chat, error) {
	if params == nil {
		params = &SearchChatsParams{}
	}
	var items []Chat
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.SearchChats(ctx, params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		hasNext = result.Meta.Paginate.HasNext
	}
	return items, nil
}

func (s *SearchServiceImpl) SearchMessages(ctx context.Context, params *SearchMessagesParams) (*SearchMessagesResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/search/messages", s.baseURL))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.Query != nil {
		q.Set("query", fmt.Sprintf("%v", *params.Query))
	}
	if params != nil && params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params != nil && params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	if params != nil && params.Order != nil {
		q.Set("order", string(*params.Order))
	}
	if params != nil && params.Sort != nil {
		q.Set("sort", string(*params.Sort))
	}
	if params != nil && params.CreatedFrom != nil {
		q.Set("created_from", params.CreatedFrom.Format(time.RFC3339))
	}
	if params != nil && params.CreatedTo != nil {
		q.Set("created_to", params.CreatedTo.Format(time.RFC3339))
	}
	if params != nil {
		for _, v := range params.ChatIDs {
			q.Add("chat_ids[]", fmt.Sprintf("%v", v))
		}
	}
	if params != nil {
		for _, v := range params.UserIDs {
			q.Add("user_ids[]", fmt.Sprintf("%v", v))
		}
	}
	if params != nil && params.Active != nil {
		q.Set("active", fmt.Sprintf("%v", *params.Active))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result SearchMessagesResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *SearchServiceImpl) SearchMessagesAll(ctx context.Context, params *SearchMessagesParams) ([]Message, error) {
	if params == nil {
		params = &SearchMessagesParams{}
	}
	var items []Message
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.SearchMessages(ctx, params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		hasNext = result.Meta.Paginate.HasNext
	}
	return items, nil
}

func (s *SearchServiceImpl) SearchUsers(ctx context.Context, params *SearchUsersParams) (*SearchUsersResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/search/users", s.baseURL))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.Query != nil {
		q.Set("query", fmt.Sprintf("%v", *params.Query))
	}
	if params != nil && params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params != nil && params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	if params != nil && params.Sort != nil {
		q.Set("sort", string(*params.Sort))
	}
	if params != nil && params.Order != nil {
		q.Set("order", string(*params.Order))
	}
	if params != nil && params.CreatedFrom != nil {
		q.Set("created_from", params.CreatedFrom.Format(time.RFC3339))
	}
	if params != nil && params.CreatedTo != nil {
		q.Set("created_to", params.CreatedTo.Format(time.RFC3339))
	}
	if params != nil {
		for _, v := range params.CompanyRoles {
			q.Add("company_roles[]", fmt.Sprintf("%v", v))
		}
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result SearchUsersResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *SearchServiceImpl) SearchUsersAll(ctx context.Context, params *SearchUsersParams) ([]User, error) {
	if params == nil {
		params = &SearchUsersParams{}
	}
	var items []User
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.SearchUsers(ctx, params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		hasNext = result.Meta.Paginate.HasNext
	}
	return items, nil
}

type TasksService interface {
	ListTasks(ctx context.Context, params *ListTasksParams) (*ListTasksResponse, error)
	ListTasksAll(ctx context.Context, params *ListTasksParams) ([]Task, error)
	GetTask(ctx context.Context, id int32) (*Task, error)
	CreateTask(ctx context.Context, request TaskCreateRequest) (*Task, error)
	UpdateTask(ctx context.Context, id int32, request TaskUpdateRequest) (*Task, error)
	DeleteTask(ctx context.Context, id int32) error
}

type TasksServiceStub struct{}

func (s *TasksServiceStub) ListTasks(ctx context.Context, params *ListTasksParams) (*ListTasksResponse, error) {
	return nil, NotImplementedError{Method: "Tasks.listTasks"}
}

func (s *TasksServiceStub) ListTasksAll(ctx context.Context, params *ListTasksParams) ([]Task, error) {
	return nil, NotImplementedError{Method: "Tasks.listTasksAll"}
}

func (s *TasksServiceStub) GetTask(ctx context.Context, id int32) (*Task, error) {
	return nil, NotImplementedError{Method: "Tasks.getTask"}
}

func (s *TasksServiceStub) CreateTask(ctx context.Context, request TaskCreateRequest) (*Task, error) {
	return nil, NotImplementedError{Method: "Tasks.createTask"}
}

func (s *TasksServiceStub) UpdateTask(ctx context.Context, id int32, request TaskUpdateRequest) (*Task, error) {
	return nil, NotImplementedError{Method: "Tasks.updateTask"}
}

func (s *TasksServiceStub) DeleteTask(ctx context.Context, id int32) error {
	return NotImplementedError{Method: "Tasks.deleteTask"}
}

type TasksServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *TasksServiceImpl) ListTasks(ctx context.Context, params *ListTasksParams) (*ListTasksResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/tasks", s.baseURL))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.Status != nil {
		q.Set("status", string(*params.Status))
	}
	if params != nil {
		for _, v := range params.ChatIDs {
			q.Add("chat_ids[]", fmt.Sprintf("%v", v))
		}
	}
	if params != nil {
		for _, v := range params.PerformerIDs {
			q.Add("performer_ids[]", fmt.Sprintf("%v", v))
		}
	}
	if params != nil && params.AuthorID != nil {
		q.Set("author_id", fmt.Sprintf("%v", *params.AuthorID))
	}
	if params != nil && params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params != nil && params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListTasksResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *TasksServiceImpl) ListTasksAll(ctx context.Context, params *ListTasksParams) ([]Task, error) {
	if params == nil {
		params = &ListTasksParams{}
	}
	var items []Task
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.ListTasks(ctx, params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		if result.Meta.Paginate.HasNext != nil {
			hasNext = *result.Meta.Paginate.HasNext
		}
	}
	return items, nil
}

func (s *TasksServiceImpl) GetTask(ctx context.Context, id int32) (*Task, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/tasks/%v", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data Task `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *TasksServiceImpl) CreateTask(ctx context.Context, request TaskCreateRequest) (*Task, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/tasks", s.baseURL), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusCreated:
		var result struct {
			Data Task `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *TasksServiceImpl) UpdateTask(ctx context.Context, id int32, request TaskUpdateRequest) (*Task, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/tasks/%v", s.baseURL, id), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data Task `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *TasksServiceImpl) DeleteTask(ctx context.Context, id int32) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/tasks/%v", s.baseURL, id), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

type UsersService interface {
	ListUsers(ctx context.Context, params *ListUsersParams) (*ListUsersResponse, error)
	ListUsersAll(ctx context.Context, params *ListUsersParams) ([]User, error)
	GetUser(ctx context.Context, id int32) (*User, error)
	GetUserStatus(ctx context.Context, userId int32) (*UserStatus, error)
	CreateUser(ctx context.Context, request UserCreateRequest) (*User, error)
	UpdateUser(ctx context.Context, id int32, request UserUpdateRequest) (*User, error)
	UpdateUserAvatar(ctx context.Context, userId int32, image io.Reader) (*AvatarData, error)
	UpdateUserStatus(ctx context.Context, userId int32, request StatusUpdateRequest) (*UserStatus, error)
	DeleteUser(ctx context.Context, id int32) error
	DeleteUserAvatar(ctx context.Context, userId int32) error
	DeleteUserStatus(ctx context.Context, userId int32) error
}

type UsersServiceStub struct{}

func (s *UsersServiceStub) ListUsers(ctx context.Context, params *ListUsersParams) (*ListUsersResponse, error) {
	return nil, NotImplementedError{Method: "Users.listUsers"}
}

func (s *UsersServiceStub) ListUsersAll(ctx context.Context, params *ListUsersParams) ([]User, error) {
	return nil, NotImplementedError{Method: "Users.listUsersAll"}
}

func (s *UsersServiceStub) GetUser(ctx context.Context, id int32) (*User, error) {
	return nil, NotImplementedError{Method: "Users.getUser"}
}

func (s *UsersServiceStub) GetUserStatus(ctx context.Context, userId int32) (*UserStatus, error) {
	return nil, NotImplementedError{Method: "Users.getUserStatus"}
}

func (s *UsersServiceStub) CreateUser(ctx context.Context, request UserCreateRequest) (*User, error) {
	return nil, NotImplementedError{Method: "Users.createUser"}
}

func (s *UsersServiceStub) UpdateUser(ctx context.Context, id int32, request UserUpdateRequest) (*User, error) {
	return nil, NotImplementedError{Method: "Users.updateUser"}
}

func (s *UsersServiceStub) UpdateUserAvatar(ctx context.Context, userId int32, image io.Reader) (*AvatarData, error) {
	return nil, NotImplementedError{Method: "Users.updateUserAvatar"}
}

func (s *UsersServiceStub) UpdateUserStatus(ctx context.Context, userId int32, request StatusUpdateRequest) (*UserStatus, error) {
	return nil, NotImplementedError{Method: "Users.updateUserStatus"}
}

func (s *UsersServiceStub) DeleteUser(ctx context.Context, id int32) error {
	return NotImplementedError{Method: "Users.deleteUser"}
}

func (s *UsersServiceStub) DeleteUserAvatar(ctx context.Context, userId int32) error {
	return NotImplementedError{Method: "Users.deleteUserAvatar"}
}

func (s *UsersServiceStub) DeleteUserStatus(ctx context.Context, userId int32) error {
	return NotImplementedError{Method: "Users.deleteUserStatus"}
}

type UsersServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *UsersServiceImpl) ListUsers(ctx context.Context, params *ListUsersParams) (*ListUsersResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/users", s.baseURL))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	if params != nil && params.Query != nil {
		q.Set("query", fmt.Sprintf("%v", *params.Query))
	}
	if params != nil && params.Limit != nil {
		q.Set("limit", fmt.Sprintf("%v", *params.Limit))
	}
	if params != nil && params.Cursor != nil {
		q.Set("cursor", fmt.Sprintf("%v", *params.Cursor))
	}
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListUsersResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *UsersServiceImpl) ListUsersAll(ctx context.Context, params *ListUsersParams) ([]User, error) {
	if params == nil {
		params = &ListUsersParams{}
	}
	var items []User
	var cursor *string
	hasNext := true
	for hasNext {
		params.Cursor = cursor
		result, err := s.ListUsers(ctx, params)
		if err != nil {
			return nil, err
		}
		items = append(items, result.Data...)
		if len(result.Data) == 0 {
			return items, nil
		}
		nextPage := result.Meta.Paginate.NextPage
		cursor = &nextPage
		if result.Meta.Paginate.HasNext != nil {
			hasNext = *result.Meta.Paginate.HasNext
		}
	}
	return items, nil
}

func (s *UsersServiceImpl) GetUser(ctx context.Context, id int32) (*User, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/users/%v", s.baseURL, id), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data User `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *UsersServiceImpl) GetUserStatus(ctx context.Context, userId int32) (*UserStatus, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/users/%v/status", s.baseURL, userId), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data UserStatus `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *UsersServiceImpl) CreateUser(ctx context.Context, request UserCreateRequest) (*User, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/users", s.baseURL), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusCreated:
		var result struct {
			Data User `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *UsersServiceImpl) UpdateUser(ctx context.Context, id int32, request UserUpdateRequest) (*User, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/users/%v", s.baseURL, id), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data User `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *UsersServiceImpl) UpdateUserAvatar(ctx context.Context, userId int32, image io.Reader) (*AvatarData, error) {
	pr, pw := io.Pipe()
	writer := multipart.NewWriter(pw)
	go func() {
		defer pw.Close()
		defer writer.Close()
		part, err := writer.CreateFormFile("image", "upload")
		if err != nil {
			pw.CloseWithError(err)
			return
		}
		if _, err := io.Copy(part, image); err != nil {
			pw.CloseWithError(err)
			return
		}
	}()
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/users/%v/avatar", s.baseURL, userId), pr)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", writer.FormDataContentType())
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data AvatarData `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *UsersServiceImpl) UpdateUserStatus(ctx context.Context, userId int32, request StatusUpdateRequest) (*UserStatus, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "PUT", fmt.Sprintf("%s/users/%v/status", s.baseURL, userId), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result struct {
			Data UserStatus `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *UsersServiceImpl) DeleteUser(ctx context.Context, id int32) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/users/%v", s.baseURL, id), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *UsersServiceImpl) DeleteUserAvatar(ctx context.Context, userId int32) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/users/%v/avatar", s.baseURL, userId), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *UsersServiceImpl) DeleteUserStatus(ctx context.Context, userId int32) error {
	req, err := http.NewRequestWithContext(ctx, "DELETE", fmt.Sprintf("%s/users/%v/status", s.baseURL, userId), nil)
	if err != nil {
		return err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

type ViewsService interface {
	SubmitViewResponse(ctx context.Context, viewId string, request SubmitViewResponseRequest) (*SubmitViewResponseResult, error)
	OpenView(ctx context.Context, request OpenViewRequest) (*OpenViewResult, error)
}

type ViewsServiceStub struct{}

func (s *ViewsServiceStub) SubmitViewResponse(ctx context.Context, viewId string, request SubmitViewResponseRequest) (*SubmitViewResponseResult, error) {
	return nil, NotImplementedError{Method: "Views.submitViewResponse"}
}

func (s *ViewsServiceStub) OpenView(ctx context.Context, request OpenViewRequest) (*OpenViewResult, error) {
	return nil, NotImplementedError{Method: "Views.openView"}
}

type ViewsServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *ViewsServiceImpl) SubmitViewResponse(ctx context.Context, viewId string, request SubmitViewResponseRequest) (*SubmitViewResponseResult, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/views/%v/submit_response", s.baseURL, viewId), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result SubmitViewResponseResult
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *ViewsServiceImpl) OpenView(ctx context.Context, request OpenViewRequest) (*OpenViewResult, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/views/open", s.baseURL), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusCreated:
		var result OpenViewResult
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

// Deprecated: CommonService is kept for backward compatibility — use the new service(s).
type CommonService interface {
	GetUploadParams(ctx context.Context) (*UploadParams, error)
	UploadFile(ctx context.Context, directUrl string, request FileUploadRequest) error
	ListProperties(ctx context.Context, params ListPropertiesParams) (*ListPropertiesResponse, error)
	RequestExport(ctx context.Context, request ExportRequest) (*ChatExport, error)
	DownloadExport(ctx context.Context, id int32) (string, error)
}

type CommonServiceStub struct{}

func (s *CommonServiceStub) GetUploadParams(ctx context.Context) (*UploadParams, error) {
	return nil, NotImplementedError{Method: "Common.getUploadParams"}
}

func (s *CommonServiceStub) UploadFile(ctx context.Context, directUrl string, request FileUploadRequest) error {
	return NotImplementedError{Method: "Common.uploadFile"}
}

func (s *CommonServiceStub) ListProperties(ctx context.Context, params ListPropertiesParams) (*ListPropertiesResponse, error) {
	return nil, NotImplementedError{Method: "Common.listProperties"}
}

func (s *CommonServiceStub) RequestExport(ctx context.Context, request ExportRequest) (*ChatExport, error) {
	return nil, NotImplementedError{Method: "Common.requestExport"}
}

func (s *CommonServiceStub) DownloadExport(ctx context.Context, id int32) (string, error) {
	return "", NotImplementedError{Method: "Common.downloadExport"}
}

type CommonServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *CommonServiceImpl) GetUploadParams(ctx context.Context) (*UploadParams, error) {
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/uploads", s.baseURL), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusCreated:
		var result UploadParams
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *CommonServiceImpl) UploadFile(ctx context.Context, directUrl string, request FileUploadRequest) error {
	pr, pw := io.Pipe()
	writer := multipart.NewWriter(pw)
	go func() {
		defer pw.Close()
		defer writer.Close()
		if request.ACL != nil {
			writer.WriteField("acl", fmt.Sprintf("%v", *request.ACL))
		}
		if request.Bucket != nil {
			writer.WriteField("bucket", fmt.Sprintf("%v", *request.Bucket))
		}
		writer.WriteField("Content-Disposition", fmt.Sprintf("%v", request.ContentDisposition))
		writer.WriteField("policy", fmt.Sprintf("%v", request.Policy))
		writer.WriteField("x-amz-credential", fmt.Sprintf("%v", request.XAMZCredential))
		writer.WriteField("x-amz-algorithm", fmt.Sprintf("%v", request.XAMZAlgorithm))
		writer.WriteField("x-amz-date", fmt.Sprintf("%v", request.XAMZDate))
		writer.WriteField("x-amz-signature", fmt.Sprintf("%v", request.XAMZSignature))
		writer.WriteField("key", fmt.Sprintf("%v", request.Key))
		part, err := writer.CreateFormFile("file", "upload")
		if err != nil {
			pw.CloseWithError(err)
			return
		}
		if _, err := io.Copy(part, request.File); err != nil {
			pw.CloseWithError(err)
			return
		}
	}()
	req, err := http.NewRequestWithContext(ctx, "POST", directUrl, pr)
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", writer.FormDataContentType())
	resp, err := doWithRetry(http.DefaultClient, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

func (s *CommonServiceImpl) ListProperties(ctx context.Context, params ListPropertiesParams) (*ListPropertiesResponse, error) {
	u, err := url.Parse(fmt.Sprintf("%s/custom_properties", s.baseURL))
	if err != nil {
		return nil, err
	}
	q := u.Query()
	q.Set("entity_type", string(params.EntityType))
	u.RawQuery = q.Encode()
	req, err := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if err != nil {
		return nil, err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusOK:
		var result ListPropertiesResponse
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *CommonServiceImpl) RequestExport(ctx context.Context, request ExportRequest) (*ChatExport, error) {
	body, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/chats/exports", s.baseURL), bytes.NewReader(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Prefer", "return=representation")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusAccepted:
		var result struct {
			Data ChatExport `json:"data"`
		}
		if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
			return nil, err
		}
		return &result.Data, nil
	default:
		return nil, errorFromResponse(resp)
	}
}

func (s *CommonServiceImpl) DownloadExport(ctx context.Context, id int32) (string, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", fmt.Sprintf("%s/chats/exports/%v", s.baseURL, id), nil)
	if err != nil {
		return "", err
	}
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusFound:
		location := resp.Header.Get("Location")
		if location == "" {
			return "", errors.New("missing Location header in redirect response")
		}
		return location, nil
	default:
		return "", errorFromResponse(resp)
	}
}

// Deprecated: LinkPreviewsService is kept for backward compatibility — use the new service(s).
type LinkPreviewsService interface {
	CreateLinkPreviews(ctx context.Context, id int32, request LinkPreviewsRequest) error
}

type LinkPreviewsServiceStub struct{}

func (s *LinkPreviewsServiceStub) CreateLinkPreviews(ctx context.Context, id int32, request LinkPreviewsRequest) error {
	return NotImplementedError{Method: "Link Previews.createLinkPreviews"}
}

type LinkPreviewsServiceImpl struct {
	baseURL string
	client  *http.Client
}

func (s *LinkPreviewsServiceImpl) CreateLinkPreviews(ctx context.Context, id int32, request LinkPreviewsRequest) error {
	body, err := json.Marshal(request)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", fmt.Sprintf("%s/messages/%v/link_previews", s.baseURL, id), bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := doWithRetry(s.client, req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusNoContent:
		return nil
	default:
		return errorFromResponse(resp)
	}
}

type PachcaClient struct {
	AppFunctions      AppFunctionsService
	Apps              AppsService
	Bots              BotsService
	Chats             ChatsService
	Common            CommonService
	Company           CompanyService
	CustomProperties  CustomPropertiesService
	Drafts            DraftsService
	Files             FilesService
	GroupTags         GroupTagsService
	ImportantMessages ImportantMessagesService
	LinkPreviews      LinkPreviewsService
	Members           MembersService
	Messages          MessagesService
	Oauth             OAuthService
	Profile           ProfileService
	Reactions         ReactionsService
	ReadMembers       ReadMembersService
	Search            SearchService
	Security          SecurityService
	Tasks             TasksService
	Threads           ThreadsService
	Users             UsersService
	Views             ViewsService
}

type clientConfig struct {
	baseURL string
	appFunctions AppFunctionsService
	apps AppsService
	bots BotsService
	chats ChatsService
	common CommonService
	company CompanyService
	customProperties CustomPropertiesService
	drafts DraftsService
	files FilesService
	groupTags GroupTagsService
	importantMessages ImportantMessagesService
	linkPreviews LinkPreviewsService
	members MembersService
	messages MessagesService
	oauth OAuthService
	profile ProfileService
	reactions ReactionsService
	readMembers ReadMembersService
	search SearchService
	security SecurityService
	tasks TasksService
	threads ThreadsService
	users UsersService
	views ViewsService
}

type ClientOption func(*clientConfig)

type stubClientConfig struct {
	appFunctions AppFunctionsService
	apps AppsService
	bots BotsService
	chats ChatsService
	common CommonService
	company CompanyService
	customProperties CustomPropertiesService
	drafts DraftsService
	files FilesService
	groupTags GroupTagsService
	importantMessages ImportantMessagesService
	linkPreviews LinkPreviewsService
	members MembersService
	messages MessagesService
	oauth OAuthService
	profile ProfileService
	reactions ReactionsService
	readMembers ReadMembersService
	search SearchService
	security SecurityService
	tasks TasksService
	threads ThreadsService
	users UsersService
	views ViewsService
}

type StubClientOption func(*stubClientConfig)

const PachcaAPIURL = "https://api.pachca.com/api/shared/v1"

func WithBaseURL(baseURL string) ClientOption {
	return func(cfg *clientConfig) { cfg.baseURL = baseURL }
}

func WithAppFunctions(service AppFunctionsService) ClientOption {
	return func(cfg *clientConfig) { cfg.appFunctions = service }
}

func WithApps(service AppsService) ClientOption {
	return func(cfg *clientConfig) { cfg.apps = service }
}

func WithBots(service BotsService) ClientOption {
	return func(cfg *clientConfig) { cfg.bots = service }
}

func WithChats(service ChatsService) ClientOption {
	return func(cfg *clientConfig) { cfg.chats = service }
}

func WithCommon(service CommonService) ClientOption {
	return func(cfg *clientConfig) { cfg.common = service }
}

func WithCompany(service CompanyService) ClientOption {
	return func(cfg *clientConfig) { cfg.company = service }
}

func WithCustomProperties(service CustomPropertiesService) ClientOption {
	return func(cfg *clientConfig) { cfg.customProperties = service }
}

func WithDrafts(service DraftsService) ClientOption {
	return func(cfg *clientConfig) { cfg.drafts = service }
}

func WithFiles(service FilesService) ClientOption {
	return func(cfg *clientConfig) { cfg.files = service }
}

func WithGroupTags(service GroupTagsService) ClientOption {
	return func(cfg *clientConfig) { cfg.groupTags = service }
}

func WithImportantMessages(service ImportantMessagesService) ClientOption {
	return func(cfg *clientConfig) { cfg.importantMessages = service }
}

func WithLinkPreviews(service LinkPreviewsService) ClientOption {
	return func(cfg *clientConfig) { cfg.linkPreviews = service }
}

func WithMembers(service MembersService) ClientOption {
	return func(cfg *clientConfig) { cfg.members = service }
}

func WithMessages(service MessagesService) ClientOption {
	return func(cfg *clientConfig) { cfg.messages = service }
}

func WithOauth(service OAuthService) ClientOption {
	return func(cfg *clientConfig) { cfg.oauth = service }
}

func WithProfile(service ProfileService) ClientOption {
	return func(cfg *clientConfig) { cfg.profile = service }
}

func WithReactions(service ReactionsService) ClientOption {
	return func(cfg *clientConfig) { cfg.reactions = service }
}

func WithReadMembers(service ReadMembersService) ClientOption {
	return func(cfg *clientConfig) { cfg.readMembers = service }
}

func WithSearch(service SearchService) ClientOption {
	return func(cfg *clientConfig) { cfg.search = service }
}

func WithSecurity(service SecurityService) ClientOption {
	return func(cfg *clientConfig) { cfg.security = service }
}

func WithTasks(service TasksService) ClientOption {
	return func(cfg *clientConfig) { cfg.tasks = service }
}

func WithThreads(service ThreadsService) ClientOption {
	return func(cfg *clientConfig) { cfg.threads = service }
}

func WithUsers(service UsersService) ClientOption {
	return func(cfg *clientConfig) { cfg.users = service }
}

func WithViews(service ViewsService) ClientOption {
	return func(cfg *clientConfig) { cfg.views = service }
}

func WithStubAppFunctions(service AppFunctionsService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.appFunctions = service }
}

func WithStubApps(service AppsService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.apps = service }
}

func WithStubBots(service BotsService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.bots = service }
}

func WithStubChats(service ChatsService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.chats = service }
}

func WithStubCommon(service CommonService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.common = service }
}

func WithStubCompany(service CompanyService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.company = service }
}

func WithStubCustomProperties(service CustomPropertiesService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.customProperties = service }
}

func WithStubDrafts(service DraftsService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.drafts = service }
}

func WithStubFiles(service FilesService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.files = service }
}

func WithStubGroupTags(service GroupTagsService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.groupTags = service }
}

func WithStubImportantMessages(service ImportantMessagesService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.importantMessages = service }
}

func WithStubLinkPreviews(service LinkPreviewsService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.linkPreviews = service }
}

func WithStubMembers(service MembersService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.members = service }
}

func WithStubMessages(service MessagesService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.messages = service }
}

func WithStubOauth(service OAuthService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.oauth = service }
}

func WithStubProfile(service ProfileService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.profile = service }
}

func WithStubReactions(service ReactionsService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.reactions = service }
}

func WithStubReadMembers(service ReadMembersService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.readMembers = service }
}

func WithStubSearch(service SearchService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.search = service }
}

func WithStubSecurity(service SecurityService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.security = service }
}

func WithStubTasks(service TasksService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.tasks = service }
}

func WithStubThreads(service ThreadsService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.threads = service }
}

func WithStubUsers(service UsersService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.users = service }
}

func WithStubViews(service ViewsService) StubClientOption {
	return func(cfg *stubClientConfig) { cfg.views = service }
}

func NewPachcaClient(token string, opts ...ClientOption) *PachcaClient {
	cfg := clientConfig{baseURL: PachcaAPIURL}
	for _, opt := range opts {
		opt(&cfg)
	}
	client := &http.Client{
		Transport: &authTransport{token: token, base: http.DefaultTransport},
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	var appFunctions AppFunctionsService = &AppFunctionsServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.appFunctions != nil {
		appFunctions = cfg.appFunctions
	}
	var apps AppsService = &AppsServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.apps != nil {
		apps = cfg.apps
	}
	var bots BotsService = &BotsServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.bots != nil {
		bots = cfg.bots
	}
	var chats ChatsService = &ChatsServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.chats != nil {
		chats = cfg.chats
	}
	var common CommonService = &CommonServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.common != nil {
		common = cfg.common
	}
	var company CompanyService = &CompanyServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.company != nil {
		company = cfg.company
	}
	var customProperties CustomPropertiesService = &CustomPropertiesServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.customProperties != nil {
		customProperties = cfg.customProperties
	}
	var drafts DraftsService = &DraftsServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.drafts != nil {
		drafts = cfg.drafts
	}
	var files FilesService = &FilesServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.files != nil {
		files = cfg.files
	}
	var groupTags GroupTagsService = &GroupTagsServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.groupTags != nil {
		groupTags = cfg.groupTags
	}
	var importantMessages ImportantMessagesService = &ImportantMessagesServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.importantMessages != nil {
		importantMessages = cfg.importantMessages
	}
	var linkPreviews LinkPreviewsService = &LinkPreviewsServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.linkPreviews != nil {
		linkPreviews = cfg.linkPreviews
	}
	var members MembersService = &MembersServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.members != nil {
		members = cfg.members
	}
	var messages MessagesService = &MessagesServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.messages != nil {
		messages = cfg.messages
	}
	var oauth OAuthService = &OAuthServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.oauth != nil {
		oauth = cfg.oauth
	}
	var profile ProfileService = &ProfileServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.profile != nil {
		profile = cfg.profile
	}
	var reactions ReactionsService = &ReactionsServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.reactions != nil {
		reactions = cfg.reactions
	}
	var readMembers ReadMembersService = &ReadMembersServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.readMembers != nil {
		readMembers = cfg.readMembers
	}
	var search SearchService = &SearchServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.search != nil {
		search = cfg.search
	}
	var security SecurityService = &SecurityServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.security != nil {
		security = cfg.security
	}
	var tasks TasksService = &TasksServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.tasks != nil {
		tasks = cfg.tasks
	}
	var threads ThreadsService = &ThreadsServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.threads != nil {
		threads = cfg.threads
	}
	var users UsersService = &UsersServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.users != nil {
		users = cfg.users
	}
	var views ViewsService = &ViewsServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.views != nil {
		views = cfg.views
	}
	return &PachcaClient{
		AppFunctions     : appFunctions,
		Apps             : apps,
		Bots             : bots,
		Chats            : chats,
		Common           : common,
		Company          : company,
		CustomProperties : customProperties,
		Drafts           : drafts,
		Files            : files,
		GroupTags        : groupTags,
		ImportantMessages: importantMessages,
		LinkPreviews     : linkPreviews,
		Members          : members,
		Messages         : messages,
		Oauth            : oauth,
		Profile          : profile,
		Reactions        : reactions,
		ReadMembers      : readMembers,
		Search           : search,
		Security         : security,
		Tasks            : tasks,
		Threads          : threads,
		Users            : users,
		Views            : views,
	}
}

func NewPachcaClientWithHTTP(baseURL string, client *http.Client, opts ...ClientOption) *PachcaClient {
	cfg := clientConfig{baseURL: baseURL}
	for _, opt := range opts {
		opt(&cfg)
	}
	var appFunctions AppFunctionsService = &AppFunctionsServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.appFunctions != nil {
		appFunctions = cfg.appFunctions
	}
	var apps AppsService = &AppsServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.apps != nil {
		apps = cfg.apps
	}
	var bots BotsService = &BotsServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.bots != nil {
		bots = cfg.bots
	}
	var chats ChatsService = &ChatsServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.chats != nil {
		chats = cfg.chats
	}
	var common CommonService = &CommonServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.common != nil {
		common = cfg.common
	}
	var company CompanyService = &CompanyServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.company != nil {
		company = cfg.company
	}
	var customProperties CustomPropertiesService = &CustomPropertiesServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.customProperties != nil {
		customProperties = cfg.customProperties
	}
	var drafts DraftsService = &DraftsServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.drafts != nil {
		drafts = cfg.drafts
	}
	var files FilesService = &FilesServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.files != nil {
		files = cfg.files
	}
	var groupTags GroupTagsService = &GroupTagsServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.groupTags != nil {
		groupTags = cfg.groupTags
	}
	var importantMessages ImportantMessagesService = &ImportantMessagesServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.importantMessages != nil {
		importantMessages = cfg.importantMessages
	}
	var linkPreviews LinkPreviewsService = &LinkPreviewsServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.linkPreviews != nil {
		linkPreviews = cfg.linkPreviews
	}
	var members MembersService = &MembersServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.members != nil {
		members = cfg.members
	}
	var messages MessagesService = &MessagesServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.messages != nil {
		messages = cfg.messages
	}
	var oauth OAuthService = &OAuthServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.oauth != nil {
		oauth = cfg.oauth
	}
	var profile ProfileService = &ProfileServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.profile != nil {
		profile = cfg.profile
	}
	var reactions ReactionsService = &ReactionsServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.reactions != nil {
		reactions = cfg.reactions
	}
	var readMembers ReadMembersService = &ReadMembersServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.readMembers != nil {
		readMembers = cfg.readMembers
	}
	var search SearchService = &SearchServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.search != nil {
		search = cfg.search
	}
	var security SecurityService = &SecurityServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.security != nil {
		security = cfg.security
	}
	var tasks TasksService = &TasksServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.tasks != nil {
		tasks = cfg.tasks
	}
	var threads ThreadsService = &ThreadsServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.threads != nil {
		threads = cfg.threads
	}
	var users UsersService = &UsersServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.users != nil {
		users = cfg.users
	}
	var views ViewsService = &ViewsServiceImpl{baseURL: cfg.baseURL, client: client}
	if cfg.views != nil {
		views = cfg.views
	}
	return &PachcaClient{
		AppFunctions     : appFunctions,
		Apps             : apps,
		Bots             : bots,
		Chats            : chats,
		Common           : common,
		Company          : company,
		CustomProperties : customProperties,
		Drafts           : drafts,
		Files            : files,
		GroupTags        : groupTags,
		ImportantMessages: importantMessages,
		LinkPreviews     : linkPreviews,
		Members          : members,
		Messages         : messages,
		Oauth            : oauth,
		Profile          : profile,
		Reactions        : reactions,
		ReadMembers      : readMembers,
		Search           : search,
		Security         : security,
		Tasks            : tasks,
		Threads          : threads,
		Users            : users,
		Views            : views,
	}
}

func NewStubPachcaClient(opts ...StubClientOption) *PachcaClient {
	cfg := stubClientConfig{}
	for _, opt := range opts {
		opt(&cfg)
	}
	var appFunctions AppFunctionsService = &AppFunctionsServiceStub{}
	if cfg.appFunctions != nil {
		appFunctions = cfg.appFunctions
	}
	var apps AppsService = &AppsServiceStub{}
	if cfg.apps != nil {
		apps = cfg.apps
	}
	var bots BotsService = &BotsServiceStub{}
	if cfg.bots != nil {
		bots = cfg.bots
	}
	var chats ChatsService = &ChatsServiceStub{}
	if cfg.chats != nil {
		chats = cfg.chats
	}
	var common CommonService = &CommonServiceStub{}
	if cfg.common != nil {
		common = cfg.common
	}
	var company CompanyService = &CompanyServiceStub{}
	if cfg.company != nil {
		company = cfg.company
	}
	var customProperties CustomPropertiesService = &CustomPropertiesServiceStub{}
	if cfg.customProperties != nil {
		customProperties = cfg.customProperties
	}
	var drafts DraftsService = &DraftsServiceStub{}
	if cfg.drafts != nil {
		drafts = cfg.drafts
	}
	var files FilesService = &FilesServiceStub{}
	if cfg.files != nil {
		files = cfg.files
	}
	var groupTags GroupTagsService = &GroupTagsServiceStub{}
	if cfg.groupTags != nil {
		groupTags = cfg.groupTags
	}
	var importantMessages ImportantMessagesService = &ImportantMessagesServiceStub{}
	if cfg.importantMessages != nil {
		importantMessages = cfg.importantMessages
	}
	var linkPreviews LinkPreviewsService = &LinkPreviewsServiceStub{}
	if cfg.linkPreviews != nil {
		linkPreviews = cfg.linkPreviews
	}
	var members MembersService = &MembersServiceStub{}
	if cfg.members != nil {
		members = cfg.members
	}
	var messages MessagesService = &MessagesServiceStub{}
	if cfg.messages != nil {
		messages = cfg.messages
	}
	var oauth OAuthService = &OAuthServiceStub{}
	if cfg.oauth != nil {
		oauth = cfg.oauth
	}
	var profile ProfileService = &ProfileServiceStub{}
	if cfg.profile != nil {
		profile = cfg.profile
	}
	var reactions ReactionsService = &ReactionsServiceStub{}
	if cfg.reactions != nil {
		reactions = cfg.reactions
	}
	var readMembers ReadMembersService = &ReadMembersServiceStub{}
	if cfg.readMembers != nil {
		readMembers = cfg.readMembers
	}
	var search SearchService = &SearchServiceStub{}
	if cfg.search != nil {
		search = cfg.search
	}
	var security SecurityService = &SecurityServiceStub{}
	if cfg.security != nil {
		security = cfg.security
	}
	var tasks TasksService = &TasksServiceStub{}
	if cfg.tasks != nil {
		tasks = cfg.tasks
	}
	var threads ThreadsService = &ThreadsServiceStub{}
	if cfg.threads != nil {
		threads = cfg.threads
	}
	var users UsersService = &UsersServiceStub{}
	if cfg.users != nil {
		users = cfg.users
	}
	var views ViewsService = &ViewsServiceStub{}
	if cfg.views != nil {
		views = cfg.views
	}
	return &PachcaClient{
		AppFunctions     : appFunctions,
		Apps             : apps,
		Bots             : bots,
		Chats            : chats,
		Common           : common,
		Company          : company,
		CustomProperties : customProperties,
		Drafts           : drafts,
		Files            : files,
		GroupTags        : groupTags,
		ImportantMessages: importantMessages,
		LinkPreviews     : linkPreviews,
		Members          : members,
		Messages         : messages,
		Oauth            : oauth,
		Profile          : profile,
		Reactions        : reactions,
		ReadMembers      : readMembers,
		Search           : search,
		Security         : security,
		Tasks            : tasks,
		Threads          : threads,
		Users            : users,
		Views            : views,
	}
}

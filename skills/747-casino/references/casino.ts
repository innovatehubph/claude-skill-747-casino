import { CASINO_API_BASE } from "../../shared/constants.js";
import { CASINO_AGENTS, type CasinoAgent, type AccountType } from "../../shared/types.js";
import { getSetting } from "../db/index.js";

const API_STATUS_SUCCESS = 0;
const API_STATUS_AUTH_ERROR = 2;

// Token cache (30-second TTL)
let tokenCache: Record<string, { value: string | undefined; timestamp: number }> = {};
const TOKEN_CACHE_TTL = 30000;

export async function getAgentToken(agent: CasinoAgent): Promise<string | undefined> {
  const key = `CASINO_747_TOKEN_${agent.toUpperCase()}`;

  const cached = tokenCache[key];
  if (cached && Date.now() - cached.timestamp < TOKEN_CACHE_TTL) {
    return cached.value;
  }

  const token = await getSetting(key);
  tokenCache[key] = { value: token || undefined, timestamp: Date.now() };
  return token || undefined;
}

export function clearTokenCache(): void {
  tokenCache = {};
}

interface CasinoApiResponse {
  success: boolean;
  message?: string;
  data?: any;
}

async function callCasinoApiGet(
  endpoint: string,
  authToken: string,
  queryParams?: Record<string, any>,
  timeoutMs: number = 30000
): Promise<CasinoApiResponse> {
  if (!authToken) {
    return { success: false, message: "API token not configured" };
  }

  try {
    const searchParams = new URLSearchParams();
    if (queryParams) {
      Object.entries(queryParams).forEach(([key, value]) => {
        searchParams.append(key, String(value));
      });
    }

    const url = `${CASINO_API_BASE}${endpoint}?${searchParams.toString()}`;
    console.log(`[Casino API] GET ${endpoint} with params:`, queryParams);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const response = await fetch(url, {
      method: "GET",
      headers: {
        "accept": "text/plain",
        "authToken": authToken
      },
      signal: controller.signal
    });

    clearTimeout(timeoutId);
    const data = await response.json();

    if (!response.ok) {
      return { success: false, data, message: data.message || `HTTP ${response.status}` };
    }

    if (data.status !== undefined && data.status !== API_STATUS_SUCCESS) {
      const statusMessage = data.status === API_STATUS_AUTH_ERROR ? "Authentication failed" : data.message;
      return { success: false, data, message: statusMessage || `API status: ${data.status}` };
    }

    return { success: true, data, message: data.message };
  } catch (error: any) {
    if (error.name === "AbortError") {
      return { success: false, message: "Casino API request timed out" };
    }
    console.error("[Casino API] Error:", error);
    return { success: false, message: error.message || "Casino API error" };
  }
}

async function callCasinoApiPost(
  endpoint: string,
  authToken: string,
  bodyParams?: Record<string, any>,
  timeoutMs: number = 30000
): Promise<CasinoApiResponse> {
  if (!authToken) {
    return { success: false, message: "API token not configured" };
  }

  try {
    const requestBody = {
      authToken: authToken,
      platform: 1,
      ...bodyParams
    };

    console.log(`[Casino API] POST ${endpoint}`);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const response = await fetch(`${CASINO_API_BASE}${endpoint}`, {
      method: "POST",
      headers: {
        "accept": "text/plain",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
      signal: controller.signal
    });

    clearTimeout(timeoutId);
    const data = await response.json();

    if (!response.ok) {
      return { success: false, data, message: data.message || `HTTP ${response.status}` };
    }

    if (data.status !== undefined && data.status !== API_STATUS_SUCCESS) {
      const statusMessage = data.status === API_STATUS_AUTH_ERROR ? "Authentication failed" : data.message;
      return { success: false, data, message: statusMessage || `API status: ${data.status}` };
    }

    return { success: true, data, message: data.message };
  } catch (error: any) {
    if (error.name === "AbortError") {
      return { success: false, message: "Casino API request timed out" };
    }
    console.error("[Casino API] Error:", error);
    return { success: false, message: error.message || "Casino API error" };
  }
}

interface UserAgentResult {
  agent: CasinoAgent | null;
  clientId: string | null;
  username: string | null;
  accountType: AccountType | null;
}

// Find which agent the user belongs to
export async function findUserAgent(casinoUsername: string): Promise<UserAgentResult> {
  console.log(`[Casino] Searching for user ${casinoUsername} across all agents...`);

  // Try both player and agent account types
  const isAgentValues = [false, true];

  for (const isAgent of isAgentValues) {
    console.log(`[Casino] Trying isAgent=${isAgent} for ${casinoUsername}...`);

    // Parallel API calls to all agents
    const apiCalls = CASINO_AGENTS.map(async (agentName) => {
      const token = await getAgentToken(agentName);
      if (!token) return { agentName, result: null, isAgent };

      try {
        const result = await callCasinoApiGet("/Default/GetHierarchy", token, {
          username: casinoUsername,
          isAgent: isAgent
        });
        return { agentName, result, isAgent };
      } catch (error) {
        console.error(`[Casino] Error checking hierarchy with ${agentName}:`, error);
        return { agentName, result: null, isAgent };
      }
    });

    const results = await Promise.all(apiCalls);

    for (const { agentName, result, isAgent: foundAsAgent } of results) {
      if (!result?.success || !result.data) continue;

      const hierarchy = Array.isArray(result.data) ? result.data : result.data.hierarchy || [];
      const userInfo = result.data.user;
      const clientId = userInfo?.clientId?.toString() || null;
      const canonicalUsername = userInfo?.username || casinoUsername;

      if (hierarchy.length >= 3) {
        const thirdLevel = hierarchy[2];
        const thirdLevelUsername = (thirdLevel?.username || thirdLevel?.Username || thirdLevel?.name || "").toLowerCase();

        // Check if this username matches any of our agents
        const matchedAgent = CASINO_AGENTS.find(a => thirdLevelUsername === a.toLowerCase());

        if (matchedAgent) {
          console.log(`[Casino] Found user ${casinoUsername} (clientId: ${clientId}, isAgent: ${foundAsAgent}) under agent ${matchedAgent}`);
          return {
            agent: matchedAgent,
            clientId,
            username: canonicalUsername,
            accountType: foundAsAgent ? "agent" : "player"
          };
        }
      }
    }
  }

  console.log(`[Casino] User ${casinoUsername} not found under any agent`);
  return { agent: null, clientId: null, username: null, accountType: null };
}

// Credit chips to user's casino account
export async function creditCasinoChips(
  agent: CasinoAgent,
  username: string,
  amount: number,
  isAgent: boolean,
  nonce: string
): Promise<CasinoApiResponse> {
  const token = await getAgentToken(agent);
  if (!token) {
    return { success: false, message: `Token not configured for agent ${agent}` };
  }

  console.log(`[Casino] Crediting ${amount} chips to ${username} via ${agent} (isAgent: ${isAgent})`);

  const result = await callCasinoApiPost("/Default/Transfer", token, {
    username,
    amount: amount, // Positive for credit
    toAgent: isAgent,
    currency: "php",
    nonce,
    comment: `E-Loading deposit via NexusPay`
  });

  if (!result.success) {
    console.error(`[Casino] Failed to credit chips: ${result.message}`);
  } else {
    console.log(`[Casino] Successfully credited ${amount} chips to ${username}`);
  }

  return result;
}

// Check if demo mode (no tokens configured)
export async function isDemoMode(): Promise<boolean> {
  for (const agent of CASINO_AGENTS) {
    const token = await getAgentToken(agent);
    if (token) return false;
  }
  return true;
}

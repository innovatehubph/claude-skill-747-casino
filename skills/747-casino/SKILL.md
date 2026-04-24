---
name: 747-casino
description: |
  747 Live Casino API integration guide. This skill should be used when:
  - Integrating with 747 Live Casino (747lc.com) API
  - Building chip loading/crediting systems for 747 casino
  - Verifying user accounts across casino agents
  - Transferring chips to player or agent accounts
  - Working with the bridge.747lc.com API
version: 1.0.0
author: Claude Code
---

# 747 Live Casino API Integration

This guide provides comprehensive instructions for integrating with the 747 Live Casino API for chip loading, user verification, and balance transfers.

## API Overview

- **API Base URL:** `https://bridge.747lc.com`
- **Authentication:** Bearer token per agent
- **Response Format:** JSON with `status` field (0 = success, 2 = auth error)

## Agent Configuration

747 Casino operates through agents. Each agent has their own API token:

```typescript
// Agent names (case-sensitive in API calls)
export const CASINO_AGENTS = ["marcthepogi", "teammarc", "bossmarc747"] as const;
export type CasinoAgent = typeof CASINO_AGENTS[number];

// Account types
export type AccountType = "player" | "agent";
```

### Token Storage

Store agent tokens in your database/settings:
```
CASINO_747_TOKEN_MARCTHEPOGI=<token>
CASINO_747_TOKEN_TEAMMARC=<token>
CASINO_747_TOKEN_BOSSMARC747=<token>
```

### Token Caching

Cache tokens to reduce database lookups:

```typescript
let tokenCache: Record<string, { value: string; timestamp: number }> = {};
const TOKEN_CACHE_TTL = 30000; // 30 seconds

async function getAgentToken(agent: CasinoAgent): Promise<string | undefined> {
  const key = `CASINO_747_TOKEN_${agent.toUpperCase()}`;

  const cached = tokenCache[key];
  if (cached && Date.now() - cached.timestamp < TOKEN_CACHE_TTL) {
    return cached.value;
  }

  const token = await getSetting(key);
  tokenCache[key] = { value: token, timestamp: Date.now() };
  return token;
}
```

## API Call Patterns

### GET Request Pattern

```typescript
async function callCasinoApiGet(
  endpoint: string,
  authToken: string,
  queryParams?: Record<string, any>,
  timeoutMs: number = 30000
): Promise<CasinoApiResponse> {
  const searchParams = new URLSearchParams();
  if (queryParams) {
    Object.entries(queryParams).forEach(([key, value]) => {
      searchParams.append(key, String(value));
    });
  }

  const url = `https://bridge.747lc.com${endpoint}?${searchParams.toString()}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const response = await fetch(url, {
    method: "GET",
    headers: {
      "accept": "text/plain",
      "authToken": authToken  // Token in header, not Bearer format
    },
    signal: controller.signal
  });

  clearTimeout(timeoutId);
  const data = await response.json();

  // Check API status code
  if (data.status !== 0) {
    return { success: false, message: data.message || `Status: ${data.status}` };
  }

  return { success: true, data };
}
```

### POST Request Pattern

```typescript
async function callCasinoApiPost(
  endpoint: string,
  authToken: string,
  bodyParams?: Record<string, any>,
  timeoutMs: number = 30000
): Promise<CasinoApiResponse> {
  const requestBody = {
    authToken: authToken,  // Token also in body for POST
    platform: 1,           // Required platform identifier
    ...bodyParams
  };

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const response = await fetch(`https://bridge.747lc.com${endpoint}`, {
    method: "POST",
    headers: {
      "accept": "text/plain",
      "Content-Type": "application/json"
    },
    body: JSON.stringify(requestBody),
    signal: controller.signal
  });

  clearTimeout(timeoutId);
  const data = await response.json();

  // Status 0 = success, 2 = auth error
  if (data.status !== 0) {
    const msg = data.status === 2 ? "Authentication failed" : data.message;
    return { success: false, message: msg };
  }

  return { success: true, data };
}
```

## User Verification

### Finding User's Agent

Users belong to a specific agent in the hierarchy. Query all agents to find which one the user belongs to:

```typescript
interface UserAgentResult {
  agent: CasinoAgent | null;
  clientId: string | null;
  username: string | null;
  accountType: AccountType | null;
}

async function findUserAgent(casinoUsername: string): Promise<UserAgentResult> {
  // Try both player (isAgent=false) and agent (isAgent=true) account types
  const isAgentValues = [false, true];

  for (const isAgent of isAgentValues) {
    // Query all agents in parallel
    const apiCalls = CASINO_AGENTS.map(async (agentName) => {
      const token = await getAgentToken(agentName);
      if (!token) return { agentName, result: null, isAgent };

      const result = await callCasinoApiGet("/Default/GetHierarchy", token, {
        username: casinoUsername,
        isAgent: isAgent
      });
      return { agentName, result, isAgent };
    });

    const results = await Promise.all(apiCalls);

    for (const { agentName, result, isAgent: foundAsAgent } of results) {
      if (!result?.success || !result.data) continue;

      const hierarchy = result.data.hierarchy || result.data;
      const userInfo = result.data.user;
      const clientId = userInfo?.clientId?.toString();

      // Check hierarchy depth - user should be under one of our agents
      if (hierarchy.length >= 3) {
        const thirdLevel = hierarchy[2];
        const thirdLevelUsername = thirdLevel?.username?.toLowerCase();

        const matchedAgent = CASINO_AGENTS.find(
          a => thirdLevelUsername === a.toLowerCase()
        );

        if (matchedAgent) {
          return {
            agent: matchedAgent,
            clientId,
            username: userInfo?.username || casinoUsername,
            accountType: foundAsAgent ? "agent" : "player"
          };
        }
      }
    }
  }

  return { agent: null, clientId: null, username: null, accountType: null };
}
```

### GetHierarchy Endpoint

```
GET /Default/GetHierarchy
```

**Headers:**
```
authToken: <agent_token>
accept: text/plain
```

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| username | string | Casino username to look up |
| isAgent | boolean | true for agent accounts, false for players |

**Response:**
```json
{
  "status": 0,
  "hierarchy": [
    { "username": "root", "level": 0 },
    { "username": "master", "level": 1 },
    { "username": "marcthepogi", "level": 2 },
    { "username": "playeruser", "level": 3 }
  ],
  "user": {
    "clientId": 1234567890,
    "username": "playeruser"
  }
}
```

## Chip Transfer

### Transfer Endpoint

```
POST /Default/Transfer
```

**Request Body:**
```json
{
  "authToken": "<agent_token>",
  "platform": 1,
  "username": "playeruser",
  "amount": 100,
  "toAgent": false,
  "currency": "php",
  "nonce": "unique_transaction_id_12345",
  "comment": "E-Loading deposit"
}
```

**Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| authToken | string | Agent's API token |
| platform | number | Always 1 |
| username | string | Target user's casino username |
| amount | number | Positive for credit, negative for debit |
| toAgent | boolean | true if target is agent, false if player |
| currency | string | "php" for Philippine Peso |
| nonce | string | Unique identifier to prevent duplicates |
| comment | string | Transaction description |

**Response:**
```json
{
  "status": 0,
  "message": "Transfer successful",
  "data": {
    "transactionId": "TXN123456",
    "newBalance": 1100.00
  }
}
```

### Implementation

```typescript
async function creditCasinoChips(
  agent: CasinoAgent,
  username: string,
  amount: number,
  isAgent: boolean,
  nonce: string
): Promise<CasinoApiResponse> {
  const token = await getAgentToken(agent);
  if (!token) {
    return { success: false, message: `Token not configured for ${agent}` };
  }

  console.log(`[Casino] Crediting ${amount} chips to ${username} via ${agent}`);

  const result = await callCasinoApiPost("/Default/Transfer", token, {
    username,
    amount: amount,  // Positive for credit
    toAgent: isAgent,
    currency: "php",
    nonce,
    comment: "E-Loading deposit via NexusPay"
  });

  return result;
}
```

### Nonce Generation

Use unique nonces to prevent duplicate transactions:

```typescript
// Format: PREFIX_TXID_TIMESTAMP
const nonce = `EL_${transactionId}_${Date.now()}`;
```

## Status Codes

| Code | Meaning |
|------|---------|
| 0 | Success |
| 2 | Authentication error (invalid/expired token) |
| Other | Check `message` field for details |

## Error Handling

```typescript
interface CasinoApiResponse {
  success: boolean;
  message?: string;
  data?: any;
}

// Always check both HTTP status and API status
if (!response.ok) {
  return { success: false, message: `HTTP ${response.status}` };
}

if (data.status !== 0) {
  const msg = data.status === 2 ? "Authentication failed" : data.message;
  return { success: false, message: msg };
}
```

## Demo Mode

Check if any tokens are configured to determine demo mode:

```typescript
async function isDemoMode(): Promise<boolean> {
  for (const agent of CASINO_AGENTS) {
    const token = await getAgentToken(agent);
    if (token) return false;
  }
  return true;  // No tokens = demo mode
}
```

## Integration Flow

1. **Verify User** - Call `findUserAgent(username)` to get agent and account type
2. **Create Payment** - Use NexusPay to create payment
3. **Wait for Payment** - User completes payment via GCash/Maya
4. **Confirm Payment** - Receive callback from payment gateway
5. **Credit Chips** - Call `creditCasinoChips()` with unique nonce
6. **Update Transaction** - Mark as completed

## Configuration Required

Database/Settings:
```
CASINO_747_TOKEN_MARCTHEPOGI=<token from 747 admin>
CASINO_747_TOKEN_TEAMMARC=<token from 747 admin>
CASINO_747_TOKEN_BOSSMARC747=<token from 747 admin>
```

## Reference Implementation

Working implementation at:
- `/workspace/claude-projects/eloading/server/services/casino.ts`
- `/workspace/claude-projects/eloading/shared/types.ts`
- `/workspace/claude-projects/eloading/shared/constants.ts`

## Summary

**Authentication:** Token per agent, passed in `authToken` header (GET) or body (POST)

**User Lookup:** Query `/Default/GetHierarchy` across all agents

**Transfer:** POST to `/Default/Transfer` with unique nonce

**Key Points:**
- Always use timeout with AbortController
- Cache tokens for 30 seconds
- Check both HTTP status and `data.status`
- Use unique nonces to prevent duplicate transfers
- Query all agents in parallel for user lookup

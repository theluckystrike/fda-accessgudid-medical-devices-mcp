# fda-accessgudid-medical-devices-mcp

Live NIH and FDA AccessGUDID v3 medical device lookup over Model Context Protocol (MCP). Hospital supply-chain teams, clinical engineers, regulatory affairs specialists, and EHR integrators can verify Unique Device Identifiers (UDIs), parse barcode strings, inspect implantable devices, and pull GMDN and FDA product codes with zero API keys and zero sign-up. It connects right away.

## Hosted endpoint

Point any Streamable HTTP MCP client at the free hosted Cloudflare Worker endpoint.

```text
https://fda-accessgudid-medical-devices-mcp.lipmichal.workers.dev/mcp
```

## Available tools

| Tool | Purpose |
| --- | --- |
| `lookup_device_by_di` | Look up a medical device by Primary Device Identifier (`DI`) for brand, model, MRI safety, and distribution status |
| `parse_udi_string` | Parse a raw GS1, HIBCC, or ICCBBA UDI barcode string into DI, expiration date, lot, and serial number |
| `search_implantable_devices` | Browse the official FDA AccessGUDID implantable devices catalog with pagination and optional filtering |
| `get_device_snomed_gmdn` | Extract GMDN nomenclature codes, preferred terms, definitions, and FDA 3-letter product codes for a DI |
| `get_device_manufacturer_info` | Pull labeler company name, DUNS number, customer support contacts, and GUDID version history for a DI |

## Client configuration

Add the remote URL to Claude Desktop, Cursor, or VS Code MCP settings.

```json
{
  "mcpServers": {
    "fda-accessgudid-medical-devices": {
      "url": "https://fda-accessgudid-medical-devices-mcp.lipmichal.workers.dev/mcp"
    }
  }
}
```

## Run locally over stdio

You can also run the server locally on Node 20 or newer over stdio.

```bash
npm install
npm run build
npm start
```

## Compliance and reliability

Every upstream request queries `accessgudid.nlm.nih.gov/api/v3/` with a polite `User-Agent` header (`mcpstamp-fda-accessgudid/1.0 (hello@mcpstamp.com)`) and automatic retry on transient network or 5xx errors. Cloudflare edge caching applies only to HTTP 2xx responses, so upstream faults don't linger in cache. All five tools declare read-only, non-destructive, idempotent, open-world annotations, and the Worker negotiates protocol version `2026-07-28` down to the SDK version cleanly.

## More MCP Servers and Readiness Check

This server belongs to the public MCP directory maintained by MCPStamp and Zovo.

- [Free live-data MCP directory](https://www.mcpstamp.com/free-servers/) with hosted keyless endpoints and client setup guides.
- [Free MCP readiness checker](https://www.mcpstamp.com/check/) to score any MCP server for Claude, ChatGPT, and registry submission.
- [MCP Readiness Audit ($490)](https://www.mcpstamp.com/services/#audit) for teams shipping a production server who want a hands-on security, schema, and store review.
- [Zovo Pro MCP Bundle ($39 one-time)](https://mcp.zovo.one/buy/bundle?src=gh.fda-accessgudid-medical-devices-mcp) with hosted commercial servers and priority endpoints.

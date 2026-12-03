// Tool registry shared by the stdio and Cloudflare Worker entries.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  getDeviceManufacturerInfo,
  getDeviceSnomedGmdn,
  InputError,
  lookupDeviceByDi,
  parseUdiString,
  REPO,
  searchImplantableDevices,
} from './core.js';
import type { FetchText } from './types.js';

export const VERSION = '1.0.0';

export const META = {
  alias: 'fda-accessgudid-medical-devices',
  metaDescription:
    'Live NIH/FDA AccessGUDID v3 medical device lookup, UDI barcode parsing, implantable device catalog, GMDN codes, and manufacturer contacts over MCP.',
  intro:
    'Live NIH National Library of Medicine and FDA AccessGUDID v3 medical device lookup covering Primary DI records, UDI parsing, implantable devices, GMDN nomenclature, and manufacturer contacts.',
};

export const TOOL_INFO = [
  {
    name: 'lookup_device_by_di',
    blurb: 'Look up an FDA GUDID medical device record by Primary Device Identifier (DI) for brand, model, MRI safety, and distribution status.',
  },
  {
    name: 'parse_udi_string',
    blurb: 'Parse a raw GS1, HIBCC, or ICCBBA UDI barcode string into issuing agency, DI, expiration date, lot, and serial number.',
  },
  {
    name: 'search_implantable_devices',
    blurb: 'Browse the official FDA AccessGUDID implantable medical devices catalog with pagination and optional keyword filtering.',
  },
  {
    name: 'get_device_snomed_gmdn',
    blurb: 'Extract structured GMDN nomenclature codes, definitions, implantable flags, and FDA 3-letter product codes for a DI.',
  },
  {
    name: 'get_device_manufacturer_info',
    blurb: 'Retrieve labeler company name, DUNS number, customer support contacts, distribution status, and GUDID version history for a DI.',
  },
];

const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true } as const;

function ok(data: Record<string, unknown> & { summary: string }) {
  return {
    content: [{ type: 'text' as const, text: `${data.summary}\n\n${JSON.stringify(data, null, 2)}` }],
    structuredContent: data,
  };
}

function fail(e: unknown) {
  const msg = e instanceof Error ? e.message : String(e);
  return {
    isError: true,
    content: [{ type: 'text' as const, text: `${e instanceof InputError ? 'Error' : 'Upstream FDA AccessGUDID API error'}: ${msg}` }],
  };
}

const wrap = <A>(fn: (a: A) => Promise<Record<string, unknown> & { summary: string }>) => async (a: A) => {
  try {
    return ok(await fn(a));
  } catch (e) {
    return fail(e);
  }
};

export function createServer(fetchText: FetchText): McpServer {
  const server = new McpServer({ name: REPO, version: VERSION });

  server.registerTool(
    'lookup_device_by_di',
    {
      title: 'Look up FDA GUDID medical device by DI',
      description:
        'Look up a medical device in NIH/FDA AccessGUDID v3 by its Primary Device Identifier (DI) for brand, model, MRI safety, sterilization, and commercial distribution status.',
      inputSchema: {
        di: z.string().min(5).describe('Primary Device Identifier (e.g. "08717648200274").'),
      },
      annotations: { title: 'Look up FDA GUDID medical device by DI', ...RO },
    },
    wrap((a: any) => lookupDeviceByDi(fetchText, a))
  );

  server.registerTool(
    'parse_udi_string',
    {
      title: 'Parse medical device UDI barcode string',
      description:
        'Parse a GS1, HIBCC, or ICCBBA Unique Device Identifier (UDI) string using the official AccessGUDID parser into DI, expiration date, lot, and serial number.',
      inputSchema: {
        udi: z
          .string()
          .min(8)
          .describe('Full UDI barcode string (e.g. "(01)08717648200274(17)141120(10)7654321D(21)10987654d321").'),
      },
      annotations: { title: 'Parse medical device UDI barcode string', ...RO },
    },
    wrap((a: any) => parseUdiString(fetchText, a))
  );

  server.registerTool(
    'search_implantable_devices',
    {
      title: 'Search FDA implantable medical devices',
      description:
        'Query the official NIH/FDA AccessGUDID implantable medical devices list with pagination and optional keyword filtering.',
      inputSchema: {
        page: z.number().int().min(1).max(10000).optional().describe('Page number (default 1).'),
        page_size: z.number().int().min(1).max(50).optional().describe('Devices per page (default 15, max 50).'),
        keyword: z.string().optional().describe('Optional filter applied to returned page fields.'),
      },
      annotations: { title: 'Search FDA implantable medical devices', ...RO },
    },
    wrap((a: any) => searchImplantableDevices(fetchText, a))
  );

  server.registerTool(
    'get_device_snomed_gmdn',
    {
      title: 'Get GMDN and FDA product codes for device',
      description:
        'Extract Global Medical Device Nomenclature (GMDN) terms, definitions, implantable status, and FDA 3-letter product codes for a Device Identifier (DI).',
      inputSchema: {
        di: z.string().min(5).describe('Primary Device Identifier (e.g. "08717648200274").'),
      },
      annotations: { title: 'Get GMDN and FDA product codes for device', ...RO },
    },
    wrap((a: any) => getDeviceSnomedGmdn(fetchText, a))
  );

  server.registerTool(
    'get_device_manufacturer_info',
    {
      title: 'Get medical device manufacturer and version history',
      description:
        'Retrieve labeler company name, DUNS number, customer support phone/email contacts, commercial distribution status, and GUDID version history.',
      inputSchema: {
        di: z.string().min(5).describe('Primary Device Identifier (e.g. "08717648200274").'),
        include_history: z.boolean().optional().describe('Include published GUDID version history (default true).'),
      },
      annotations: { title: 'Get medical device manufacturer and version history', ...RO },
    },
    wrap((a: any) => getDeviceManufacturerInfo(fetchText, a))
  );

  return server;
}

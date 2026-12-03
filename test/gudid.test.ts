import { describe, expect, it } from 'vitest';
import {
  getDeviceManufacturerInfo,
  getDeviceSnomedGmdn,
  InputError,
  lookupDeviceByDi,
  parseUdiString,
  searchImplantableDevices,
} from '../src/core.js';
import { normalizeProtocolVersion } from '../src/worker.js';
import { TOOL_INFO } from '../src/tools.js';
import type { FetchText } from '../src/types.js';

const LOOKUP_JSON = JSON.stringify({
  gudid: {
    device: {
      publicDeviceRecordKey: 'a987ddbc-beba-4ae6-a807-4727f0ecaf5d',
      publicVersionNumber: 5,
      publicVersionDate: '2026-03-03T00:00:00.000Z',
      devicePublishDate: '2015-05-08T00:00:00.000Z',
      deviceCommDistributionStatus: 'In Commercial Distribution',
      brandName: 'XIENCE ALPINE',
      versionModelNumber: '1122028-15',
      catalogNumber: '1122028-15',
      companyName: 'ABBOTT VASCULAR INC.',
      dunsNumber: '964569052',
      MRISafetyStatus: 'MR Conditional',
      singleUse: true,
      rx: true,
      otc: false,
      identifiers: {
        identifier: [{ deviceId: '08717648200274', deviceIdType: 'Primary', deviceIdIssuingAgency: 'GS1' }],
      },
      gmdnTerms: {
        gmdn: [
          {
            gmdnCode: '56284',
            gmdnPTName: 'Drug-eluting coronary artery stent, non-bioabsorbable-polymer-coated',
            gmdnPTDefinition: 'A metal tubular mesh stent.',
            implantable: true,
            gmdnCodeStatus: 'Active',
          },
        ],
      },
      productCodes: {
        fdaProductCode: [{ productCode: 'NIQ', productCodeName: 'Coronary drug-eluting stent' }],
      },
      contacts: {
        customerContact: [{ phone: '+1(800)227-9902', email: 'support@abbott.com' }],
      },
      sterilization: { deviceSterile: true },
    },
  },
});

const PARSE_JSON = JSON.stringify({
  udi: '(01)08717648200274(17)141120(10)7654321D(21)10987654d321',
  issuingAgency: 'GS1',
  di: '08717648200274',
  expirationDate: '2014-11-20',
  lotNumber: '7654321D',
  serialNumber: '10987654d321',
});

const IMPLANTABLE_JSON = JSON.stringify({
  metadata: { page: 1, totalPages: 11742, totalResults: 1174105 },
  devices: [
    {
      deviceId: '10885862303622',
      publicDeviceRecordKey: '0bf775fe-0cba-4010-ba66-eab5491621f8',
      brandName: 'CORONARY STENT',
      companyName: 'MEDTRONIC',
      publicVersionNumber: 2,
    },
  ],
});

const HISTORY_JSON = JSON.stringify({
  history: {
    '5': {
      primary_di: '08717648200274',
      publicVersionNumber: '5',
      publicVersionStatus: 'Update',
      publicVersionDate: '2026-03-03T00:00:00.000Z',
    },
  },
});

const mockFetch: FetchText = async (url) => {
  if (url.includes('/devices/lookup.json')) return LOOKUP_JSON;
  if (url.includes('/parse_udi.json')) return PARSE_JSON;
  if (url.includes('/devices/implantable/list.json')) return IMPLANTABLE_JSON;
  if (url.includes('/devices/history.json')) return HISTORY_JSON;
  throw new Error(`Unexpected URL: ${url}`);
};

describe('fda-accessgudid-medical-devices-mcp', () => {
  it('registers all 5 expected tools', () => {
    expect(TOOL_INFO.map((t) => t.name)).toEqual([
      'lookup_device_by_di',
      'parse_udi_string',
      'search_implantable_devices',
      'get_device_snomed_gmdn',
      'get_device_manufacturer_info',
    ]);
  });

  it('lookupDeviceByDi returns structured device metadata', async () => {
    const res = await lookupDeviceByDi(mockFetch, { di: '08717648200274' });
    expect(res.found).toBe(true);
    expect(res.device?.brand_name).toBe('XIENCE ALPINE');
    expect(res.device?.mri_safety_status).toBe('MR Conditional');
  });

  it('lookupDeviceByDi rejects invalid DI', async () => {
    await expect(lookupDeviceByDi(mockFetch, { di: 'bad!' })).rejects.toThrow(InputError);
  });

  it('parseUdiString parses GS1 barcode components', async () => {
    const res = await parseUdiString(mockFetch, {
      udi: '(01)08717648200274(17)141120(10)7654321D(21)10987654d321',
    });
    expect(res.issuing_agency).toBe('GS1');
    expect(res.di).toBe('08717648200274');
    expect(res.lot_number).toBe('7654321D');
  });

  it('parseUdiString rejects short UDI string', async () => {
    await expect(parseUdiString(mockFetch, { udi: '1234' })).rejects.toThrow(InputError);
  });

  it('searchImplantableDevices returns paginated implantable catalog', async () => {
    const res = await searchImplantableDevices(mockFetch, { page: 1, page_size: 10 });
    expect(res.total_results).toBe(1174105);
    expect(res.devices[0].device_id).toBe('10885862303622');
  });

  it('searchImplantableDevices supports keyword filtering', async () => {
    const res = await searchImplantableDevices(mockFetch, { keyword: 'medtronic' });
    expect(res.returned).toBe(1);
  });

  it('getDeviceSnomedGmdn extracts GMDN and FDA product codes', async () => {
    const res = await getDeviceSnomedGmdn(mockFetch, { di: '08717648200274' });
    expect(res.gmdn_terms[0].gmdn_code).toBe('56284');
    expect(res.fda_product_codes[0].product_code).toBe('NIQ');
  });

  it('getDeviceManufacturerInfo returns company, DUNS, contacts, and version history', async () => {
    const res = await getDeviceManufacturerInfo(mockFetch, { di: '08717648200274' });
    expect(res.manufacturer?.company_name).toBe('ABBOTT VASCULAR INC.');
    expect(res.manufacturer?.duns_number).toBe('964569052');
    expect(res.version_history.length).toBe(1);
  });

  it('normalizeProtocolVersion clamps 2026-07-28 to SDK version', () => {
    const req = new Request('https://example.com/mcp', {
      method: 'POST',
      headers: { 'mcp-protocol-version': '2026-07-28' },
    });
    const norm = normalizeProtocolVersion(req);
    expect(norm.headers.get('mcp-protocol-version')).not.toBe('2026-07-28');
  });
});

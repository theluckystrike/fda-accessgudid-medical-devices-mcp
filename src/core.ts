// Pure domain logic for NIH/FDA AccessGUDID v3 API (accessgudid.nlm.nih.gov/api/v3/).
import type { FetchText } from './types.js';

export const REPO = 'fda-accessgudid-medical-devices-mcp';
export const BUNDLE_URL = `https://mcp.zovo.one/buy/bundle?src=gh.${REPO}`;
export const CHECK_URL = 'https://www.mcpstamp.com/check/';
export const SERVICES_URL = 'https://www.mcpstamp.com/services/#audit';
export const FREE_SERVERS_URL = 'https://www.mcpstamp.com/free-servers/';

export const GUDID_BASE = 'https://accessgudid.nlm.nih.gov/api/v3';

export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InputError';
  }
}

interface GudidIdentifier {
  deviceId?: string;
  deviceIdType?: string;
  deviceIdIssuingAgency?: string;
}

interface GudidGmdn {
  gmdnCode?: string;
  gmdnPTName?: string;
  gmdnPTDefinition?: string;
  implantable?: boolean;
  gmdnCodeStatus?: string;
}

interface GudidProductCode {
  productCode?: string;
  productCodeName?: string;
}

interface GudidContact {
  phone?: string;
  phoneExtension?: string;
  email?: string;
}

interface RawGudidDevice {
  publicDeviceRecordKey?: string;
  publicVersionNumber?: number;
  publicVersionStatus?: string;
  publicVersionDate?: string;
  devicePublishDate?: string;
  deviceRecordStatus?: string;
  deviceCommDistributionStatus?: string;
  deviceCommDistributionEndDate?: string | null;
  brandName?: string;
  versionModelNumber?: string;
  catalogNumber?: string;
  companyName?: string;
  dunsNumber?: string;
  deviceDescription?: string;
  MRISafetyStatus?: string;
  singleUse?: boolean;
  rx?: boolean;
  otc?: boolean;
  deviceKit?: boolean;
  deviceCombinationProduct?: boolean;
  labeledContainsNRL?: boolean;
  labeledNoNRL?: boolean;
  identifiers?: { identifier?: GudidIdentifier[] };
  gmdnTerms?: { gmdn?: GudidGmdn[] };
  productCodes?: { fdaProductCode?: GudidProductCode[] };
  contacts?: { customerContact?: GudidContact[] };
  sterilization?: {
    deviceSterile?: boolean;
    sterilizationPriorToUse?: boolean;
    methodTypes?: { sterilizationMethod?: string[] };
  };
}

interface RawLookupResponse {
  gudid?: { device?: RawGudidDevice };
}

interface RawParseUdiResponse {
  udi?: string;
  issuingAgency?: string;
  di?: string;
  manufacturingDateOriginal?: string | null;
  manufacturingDate?: string | null;
  expirationDateOriginal?: string | null;
  expirationDate?: string | null;
  lotNumber?: string | null;
  serialNumber?: string | null;
  donationId?: string | null;
}

interface RawImplantableListResponse {
  metadata?: { page?: number; totalPages?: number; totalResults?: number };
  devices?: Array<{
    deviceId?: string;
    deviceIdIssuingAgency?: string | null;
    publicDeviceRecordKey?: string;
    publicVersionNumber?: number;
    publicVersionDate?: string;
    brandName?: string;
    companyName?: string;
    versionModelNumber?: string;
  }>;
}

interface RawHistoryResponse {
  history?: Record<
    string,
    {
      primary_di?: string;
      publicDeviceRecordKey?: string;
      publicVersionNumber?: string;
      publicVersionStatus?: string;
      publicVersionDate?: string;
    }
  >;
}

function validateDi(raw: string): string {
  const di = raw.trim();
  if (!/^[A-Za-z0-9._/-]{5,64}$/.test(di)) {
    throw new InputError(`Invalid Device Identifier (DI) "${raw}". Example: 08717648200274.`);
  }
  return di;
}

async function fetchDeviceByDi(fetchText: FetchText, di: string): Promise<{ device: RawGudidDevice | null; source_url: string }> {
  const url = `${GUDID_BASE}/devices/lookup.json?di=${encodeURIComponent(di)}`;
  const raw = JSON.parse(await fetchText(url, { cacheTtl: 3600 })) as RawLookupResponse;
  return { device: raw.gudid?.device ?? null, source_url: url };
}

export async function lookupDeviceByDi(fetchText: FetchText, args: { di: string }) {
  const di = validateDi(args.di);
  const { device, source_url } = await fetchDeviceByDi(fetchText, di);
  if (!device) {
    return { summary: `No FDA AccessGUDID record found for DI ${di}.`, found: false, device: null, source_url };
  }
  const identifiers = device.identifiers?.identifier ?? [];
  const primaryId = identifiers.find((i) => i.deviceIdType === 'Primary') ?? identifiers[0] ?? null;
  return {
    summary: `FDA GUDID DI ${di}: ${device.brandName ?? 'Unnamed device'} (model ${device.versionModelNumber ?? 'n/a'}) by ${device.companyName ?? 'Unknown'}, status ${device.deviceCommDistributionStatus ?? 'n/a'}, MRI ${device.MRISafetyStatus ?? 'n/a'}.`,
    found: true,
    device: {
      primary_di: primaryId?.deviceId ?? di,
      issuing_agency: primaryId?.deviceIdIssuingAgency ?? null,
      record_key: device.publicDeviceRecordKey ?? null,
      brand_name: device.brandName ?? null,
      version_model_number: device.versionModelNumber ?? null,
      catalog_number: device.catalogNumber ?? null,
      company_name: device.companyName ?? null,
      duns_number: device.dunsNumber ?? null,
      description: device.deviceDescription ?? null,
      distribution_status: device.deviceCommDistributionStatus ?? null,
      mri_safety_status: device.MRISafetyStatus ?? null,
      single_use: device.singleUse ?? null,
      prescription_rx: device.rx ?? null,
      otc: device.otc ?? null,
      device_sterile: device.sterilization?.deviceSterile ?? null,
      publish_date: device.devicePublishDate ?? null,
      version_number: device.publicVersionNumber ?? null,
      version_date: device.publicVersionDate ?? null,
    },
    source_url,
  };
}

export async function parseUdiString(fetchText: FetchText, args: { udi: string }) {
  const udi = args.udi.trim();
  if (udi.length < 8) {
    throw new InputError('udi must be at least 8 characters (e.g. "(01)08717648200274(17)141120(10)7654321D").');
  }
  const url = `${GUDID_BASE}/parse_udi.json?udi=${encodeURIComponent(udi)}`;
  const raw = JSON.parse(await fetchText(url, { cacheTtl: 86400 })) as RawParseUdiResponse;
  return {
    summary: `Parsed ${raw.issuingAgency ?? 'UDI'} barcode: DI ${raw.di ?? 'n/a'}${raw.expirationDate ? `, exp ${raw.expirationDate}` : ''}${raw.lotNumber ? `, lot ${raw.lotNumber}` : ''}${raw.serialNumber ? `, serial ${raw.serialNumber}` : ''}.`,
    udi: raw.udi ?? udi,
    issuing_agency: raw.issuingAgency ?? null,
    di: raw.di ?? null,
    manufacturing_date: raw.manufacturingDate ?? null,
    expiration_date: raw.expirationDate ?? null,
    lot_number: raw.lotNumber ?? null,
    serial_number: raw.serialNumber ?? null,
    donation_id: raw.donationId ?? null,
    source_url: url,
  };
}

export async function searchImplantableDevices(
  fetchText: FetchText,
  args: { page?: number; page_size?: number; keyword?: string }
) {
  const page = Math.min(Math.max(1, args.page ?? 1), 10000);
  const pageSize = Math.min(Math.max(1, args.page_size ?? 15), 50);
  const url = `${GUDID_BASE}/devices/implantable/list.json?page=${page}&page_size=${pageSize}`;
  const raw = JSON.parse(await fetchText(url, { cacheTtl: 3600 })) as RawImplantableListResponse;
  const all = raw.devices ?? [];
  const kw = args.keyword?.trim().toLowerCase();
  const devices = kw
    ? all.filter((d) =>
        [d.deviceId, d.brandName, d.companyName, d.versionModelNumber]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(kw))
      )
    : all;
  return {
    summary: `FDA AccessGUDID implantable devices (page ${raw.metadata?.page ?? page} of ${raw.metadata?.totalPages ?? 'n/a'}, ${raw.metadata?.totalResults ?? 'n/a'} total): returning ${devices.length} device(s).`,
    page: raw.metadata?.page ?? page,
    total_pages: raw.metadata?.totalPages ?? null,
    total_results: raw.metadata?.totalResults ?? null,
    returned: devices.length,
    devices: devices.map((d) => ({
      device_id: d.deviceId ?? null,
      record_key: d.publicDeviceRecordKey ?? null,
      brand_name: d.brandName ?? null,
      company_name: d.companyName ?? null,
      version_model_number: d.versionModelNumber ?? null,
      version_number: d.publicVersionNumber ?? null,
      version_date: d.publicVersionDate ?? null,
    })),
    source_url: url,
  };
}

export async function getDeviceSnomedGmdn(fetchText: FetchText, args: { di: string }) {
  const di = validateDi(args.di);
  const { device, source_url } = await fetchDeviceByDi(fetchText, di);
  if (!device) {
    return { summary: `No FDA AccessGUDID record found for DI ${di}.`, found: false, gmdn_terms: [], fda_product_codes: [], source_url };
  }
  const gmdnTerms = (device.gmdnTerms?.gmdn ?? []).map((g) => ({
    gmdn_code: g.gmdnCode ?? null,
    preferred_term: g.gmdnPTName ?? null,
    definition: g.gmdnPTDefinition ?? null,
    implantable: g.implantable ?? null,
    status: g.gmdnCodeStatus ?? null,
  }));
  const productCodes = (device.productCodes?.fdaProductCode ?? []).map((p) => ({
    product_code: p.productCode ?? null,
    product_code_name: p.productCodeName ?? null,
  }));
  return {
    summary: `FDA GUDID clinical coding for ${device.brandName ?? di}: ${gmdnTerms.length} GMDN term(s) (${gmdnTerms.map((g) => `${g.gmdn_code} ${g.preferred_term}`).join('; ') || 'none'}) and ${productCodes.length} FDA product code(s).`,
    found: true,
    di,
    brand_name: device.brandName ?? null,
    company_name: device.companyName ?? null,
    gmdn_terms: gmdnTerms,
    fda_product_codes: productCodes,
    source_url,
  };
}

export async function getDeviceManufacturerInfo(fetchText: FetchText, args: { di: string; include_history?: boolean }) {
  const di = validateDi(args.di);
  const { device, source_url } = await fetchDeviceByDi(fetchText, di);
  if (!device) {
    return { summary: `No FDA AccessGUDID manufacturer record found for DI ${di}.`, found: false, manufacturer: null, source_url };
  }
  let versions: Array<{ version: string; status: string | null; date: string | null }> = [];
  if (args.include_history ?? true) {
    try {
      const histUrl = `${GUDID_BASE}/devices/history.json?di=${encodeURIComponent(di)}`;
      const histRaw = JSON.parse(await fetchText(histUrl, { cacheTtl: 3600 })) as RawHistoryResponse;
      versions = Object.values(histRaw.history ?? {}).map((h) => ({
        version: h.publicVersionNumber ?? '',
        status: h.publicVersionStatus ?? null,
        date: h.publicVersionDate ?? null,
      }));
    } catch {
      versions = [];
    }
  }
  const contacts = (device.contacts?.customerContact ?? []).map((c) => ({
    phone: c.phone ?? null,
    phone_extension: c.phoneExtension ?? null,
    email: c.email ?? null,
  }));
  return {
    summary: `Manufacturer for DI ${di} (${device.brandName ?? 'device'}): ${device.companyName ?? 'Unknown'} (DUNS ${device.dunsNumber ?? 'n/a'}), ${contacts.length} contact(s), ${versions.length} published version(s).`,
    found: true,
    di,
    brand_name: device.brandName ?? null,
    manufacturer: {
      company_name: device.companyName ?? null,
      duns_number: device.dunsNumber ?? null,
      distribution_status: device.deviceCommDistributionStatus ?? null,
      distribution_end_date: device.deviceCommDistributionEndDate ?? null,
      contacts,
    },
    version_history: versions,
    source_url,
  };
}

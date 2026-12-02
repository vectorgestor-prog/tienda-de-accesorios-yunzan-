import { idbGet, idbSet } from './localDb';
import {
  Banner,
  CRMCustomer,
  Category,
  Invoice,
  InvoiceStatus,
  Order,
  OrderStatus,
  Product,
  StoreSettings,
} from '../types';

const OUTBOX_KEY = 'yunzan_offline_outbox_v1';
const OFFLINE_MODE_KEY = 'yunzan_offline_mode_pref_v1';
const LAST_SYNC_KEY = 'yunzan_last_sync_v1';
const ADMIN_DELETED_PRODUCTS_KEY = 'yunzan_admin_deleted_products_v1';
const KNOWN_REMOTE_PRODUCTS_KEY = 'yunzan_known_remote_products_v1';
const CATALOG_BOOTSTRAPPED_KEY = 'yunzan_catalog_bootstrapped_v1';

export type OfflineMutation =
  | { id: string; kind: 'save_product'; entityId: string; payload: Product; createdAt: number }
  | { id: string; kind: 'delete_product'; entityId: string; createdAt: number }
  | { id: string; kind: 'save_category'; entityId: string; payload: Category; createdAt: number }
  | { id: string; kind: 'delete_category'; entityId: string; createdAt: number }
  | { id: string; kind: 'save_banner'; entityId: string; payload: Banner; createdAt: number }
  | { id: string; kind: 'delete_banner'; entityId: string; createdAt: number }
  | { id: string; kind: 'save_settings'; entityId: 'store'; payload: StoreSettings; createdAt: number }
  | {
      id: string;
      kind: 'place_order';
      entityId: string;
      payload: { order: Order; invoice: Invoice };
      createdAt: number;
    }
  | {
      id: string;
      kind: 'update_order_status';
      entityId: string;
      payload: {
        orderId: string;
        orderCode: string;
        status: OrderStatus;
        internalNotes: string;
        updatedAt: string;
      };
      createdAt: number;
    }
  | {
      id: string;
      kind: 'update_invoice_status';
      entityId: string;
      payload: { invoiceId: string; status: InvoiceStatus };
      createdAt: number;
    }
  | { id: string; kind: 'upsert_crm'; entityId: string; payload: CRMCustomer; createdAt: number }
  | {
      id: string;
      kind: 'admin_update_crm';
      entityId: string;
      payload: { id: string; patch: Partial<CRMCustomer> };
      createdAt: number;
    };

export async function getOfflineOutbox(): Promise<OfflineMutation[]> {
  const data = await idbGet<OfflineMutation[]>(OUTBOX_KEY);
  return Array.isArray(data) ? data : [];
}

export async function setOfflineOutbox(list: OfflineMutation[]): Promise<void> {
  await idbSet(OUTBOX_KEY, list);
}

export async function enqueueOfflineMutation(mutation: OfflineMutation): Promise<OfflineMutation[]> {
  const current = await getOfflineOutbox();
  let next = [...current];

  if (mutation.kind === 'delete_product') {
    next = next.filter(
      (item) => !(item.kind === 'save_product' && item.entityId === mutation.entityId)
    );
  } else if (mutation.kind === 'delete_category') {
    next = next.filter(
      (item) => !(item.kind === 'save_category' && item.entityId === mutation.entityId)
    );
  } else if (mutation.kind === 'delete_banner') {
    next = next.filter(
      (item) => !(item.kind === 'save_banner' && item.entityId === mutation.entityId)
    );
  }

  // Deduplicate repeated saves/updates for the same entity so only the latest state is synced
  const existingIdx = next.findIndex(
    (item) => item.kind === mutation.kind && item.entityId === mutation.entityId
  );

  if (existingIdx >= 0) {
    if (mutation.kind === 'admin_update_crm' && next[existingIdx].kind === 'admin_update_crm') {
      const prevPatch = next[existingIdx].payload.patch;
      next[existingIdx] = {
        ...mutation,
        payload: {
          id: mutation.payload.id,
          patch: { ...prevPatch, ...mutation.payload.patch },
        },
      };
    } else {
      next[existingIdx] = mutation;
    }
  } else {
    next.push(mutation);
  }

  await setOfflineOutbox(next);
  return next;
}

export async function readOfflineModePref(): Promise<boolean> {
  const val = await idbGet<boolean>(OFFLINE_MODE_KEY);
  return Boolean(val);
}

export async function writeOfflineModePref(enabled: boolean): Promise<void> {
  await idbSet(OFFLINE_MODE_KEY, Boolean(enabled));
}

export async function readLastSyncTime(): Promise<string | null> {
  const val = await idbGet<string>(LAST_SYNC_KEY);
  return typeof val === 'string' ? val : null;
}

export async function writeLastSyncTime(iso: string): Promise<void> {
  await idbSet(LAST_SYNC_KEY, iso);
}

export async function readAdminDeletedProductIds(): Promise<string[]> {
  const val = await idbGet<string[]>(ADMIN_DELETED_PRODUCTS_KEY);
  return Array.isArray(val) ? val.filter((id): id is string => typeof id === 'string') : [];
}

export async function markProductDeletedByAdmin(id: string): Promise<string[]> {
  const current = await readAdminDeletedProductIds();
  if (!current.includes(id)) {
    const next = [...current, id];
    await idbSet(ADMIN_DELETED_PRODUCTS_KEY, next);
    return next;
  }
  return current;
}

export async function unmarkProductDeletedByAdmin(id: string): Promise<string[]> {
  const current = await readAdminDeletedProductIds();
  if (!current.includes(id)) return current;
  const next = current.filter((item) => item !== id);
  await idbSet(ADMIN_DELETED_PRODUCTS_KEY, next);
  return next;
}

export async function readKnownRemoteProductIds(): Promise<string[]> {
  const val = await idbGet<string[]>(KNOWN_REMOTE_PRODUCTS_KEY);
  return Array.isArray(val) ? val.filter((id): id is string => typeof id === 'string') : [];
}

export async function writeKnownRemoteProductIds(ids: string[]): Promise<void> {
  const unique = Array.from(new Set(ids.filter((id) => typeof id === 'string' && id.length > 0)));
  await idbSet(KNOWN_REMOTE_PRODUCTS_KEY, unique);
}

export async function readCatalogBootstrapped(): Promise<boolean> {
  const val = await idbGet<boolean>(CATALOG_BOOTSTRAPPED_KEY);
  return Boolean(val);
}

export async function writeCatalogBootstrapped(bootstrapped: boolean): Promise<void> {
  await idbSet(CATALOG_BOOTSTRAPPED_KEY, Boolean(bootstrapped));
}

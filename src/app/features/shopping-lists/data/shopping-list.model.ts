export type ShoppingListId = string;
export type ShoppingListItemId = string;

export interface ShoppingListItem {
  id: ShoppingListItemId;
  productName: string;
  unitLabel: string;
  categoryName: string;
  quantity: number;
  purchased: boolean;
  note?: string;
}

export interface ShoppingList {
  id: ShoppingListId;
  name: string;
  createdAt: string;
  status: 'active' | 'completed';
  items: ShoppingListItem[];
  ownerId: string;
  /** Everyone with access, including the owner. */
  memberIds: string[];
  /** Display name per member uid, shown in the share dialog and overview. */
  memberNames: Record<string, string>;
  /** Members who may only view the list (no item, status or name changes). */
  readOnlyIds: string[];
  /** Members added automatically because the owner linked them; removed when unlinked. */
  autoSharedIds: string[];
}

export type ListPermission = 'edit' | 'read';

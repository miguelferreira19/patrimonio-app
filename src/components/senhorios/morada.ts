import type { Landlord, PropertyOwner } from "@/lib/types";

/** Senhorios com frações e sem morada: as cartas saem sem remetente (n.º 36). */
export function senhoriosSemMorada(
  landlords: Landlord[], owners: Pick<PropertyOwner, "landlord_id">[],
): Landlord[] {
  const comFracoes = new Set(owners.map((o) => o.landlord_id));
  return landlords.filter((l) => comFracoes.has(l.id) && !l.address?.trim());
}

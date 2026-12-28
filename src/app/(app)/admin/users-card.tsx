"use client";

import { useAction } from "@/components/forms";
import { Select } from "@/components/ui";
import { setProfileRole } from "@/lib/actions/crud";
import { ROTULO_PAPEL } from "@/lib/papeis";
import type { Profile, Role } from "@/lib/types";

function ProfileRoleSelect({ profile, isMe }: { profile: Profile; isMe: boolean }) {
  const { pending, error, run } = useAction();
  return (
    <div className="w-full sm:w-48">
      <Select
        aria-label={`Papel de ${profile.email ?? profile.display_name ?? "utilizador"}`}
        value={profile.role}
        disabled={isMe || pending}
        onChange={(e) => run(setProfileRole({ id: profile.id, role: e.target.value as Role }))}
      >
        {(["admin", "gestor", "viewer"] as const).map((r) => (
          <option key={r} value={r}>
            {ROTULO_PAPEL[r]}
          </option>
        ))}
      </Select>
      {error && <p role="alert" className="mt-1 text-xs text-perda">{error}</p>}
    </div>
  );
}

export function UsersCard({ profiles, meId }: { profiles: Profile[]; meId: string }) {
  return (
    <>
      <ul className="divide-y divide-regua">
        {profiles.map((p) => (
          <li key={p.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <p className="text-base font-semibold text-tinta">{p.display_name ?? p.email ?? "Sem nome"}</p>
              <p className="text-[13px] text-tinta-2">
                {p.display_name ? p.email : null}
                {p.id === meId && " (és tu)"}
              </p>
            </div>
            <ProfileRoleSelect profile={p} isMe={p.id === meId} />
          </li>
        ))}
      </ul>
      <p className="text-[13px] text-tinta-2">
        Um acesso novo cria-se no Supabase, em Authentication, Add user. Entra só com leitura e o papel muda-se aqui.
      </p>
    </>
  );
}

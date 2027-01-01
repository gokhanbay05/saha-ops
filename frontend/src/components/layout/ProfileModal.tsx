import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle, Compass03, Lock01, Mail01, ShieldTick, User01 } from "@untitledui/icons";
import { Avatar } from "@/components/base/avatar/avatar";
import { Badge, BadgeWithIcon } from "@/components/base/badges/badges";
import { Button } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import { AppModal } from "@/components/domain";
import { apiRequest } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import { useBrand } from "../../context/BrandContext";
import { useToast } from "../../context/ToastContext";
import { useTour } from "../../context/TourContext";
import type { User } from "../../types/api";

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  roleLabel: string;
  scopeLabel: string;
}

interface ProfileUpdateResponse {
  access_token: string;
  token_type: string;
  user: User;
}

/** Derives up to two uppercase initials from a user's full name. */
function getInitials(name?: string | null): string {
  if (!name) return "SH";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toLocaleUpperCase("tr-TR") ?? "")
    .join("");
}

/**
 * Account & security settings modal built on Untitled UI AppModal, Input, Avatar, and Button.
 * Updates user display name, email, and optional password via PUT /api/auth/profile.
 */
export function ProfileModal({ open, onClose, roleLabel, scopeLabel }: ProfileModalProps) {
  const { user, updateSession } = useAuth();
  const { workspace } = useBrand();
  const { toast } = useToast();
  const { startTour } = useTour();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset form fields whenever the modal opens so stale edits never linger
  useEffect(() => {
    if (!open) return;
    setFullName(user?.full_name ?? "");
    setEmail(user?.email ?? "");
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setError(null);
  }, [open, user]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      setError("Ad soyad alanı boş bırakılamaz.");
      return;
    }
    if (!trimmedEmail) {
      setError("E-posta adresi boş bırakılamaz.");
      return;
    }

    const wantsPasswordChange = newPassword.length > 0 || confirmPassword.length > 0;
    if (wantsPasswordChange) {
      if (!currentPassword) {
        setError("Şifre değiştirmek için mevcut şifrenizi girmelisiniz.");
        return;
      }
      if (newPassword.length < 4) {
        setError("Yeni şifre en az 4 karakter olmalıdır.");
        return;
      }
      if (newPassword !== confirmPassword) {
        setError("Yeni şifre ve tekrar alanı eşleşmiyor.");
        return;
      }
    }

    setSaving(true);
    try {
      const payload: Record<string, string> = {
        full_name: trimmedName,
        email: trimmedEmail,
      };
      if (wantsPasswordChange) {
        payload.current_password = currentPassword;
        payload.new_password = newPassword;
      }

      const res = await apiRequest<ProfileUpdateResponse>("/api/auth/profile", {
        method: "PUT",
        body: JSON.stringify(payload),
      });

      updateSession(res.access_token, res.user);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      onClose();
      toast.success("Hesap ve güvenlik bilgileriniz güncellendi.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Profil güncellenemedi.";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppModal
      open={open}
      onClose={onClose}
      size="sm"
      title="Hesap ve Güvenlik"
      subtitle="Profil bilgilerinizi ve oturum şifrenizi yönetin."
      footer={
        <>
          <Button color="secondary" size="md" onPress={onClose} isDisabled={saving}>
            Vazgeç
          </Button>
          <Button
            type="submit"
            form="profile-settings-form"
            color="primary"
            size="md"
            isLoading={saving}
            showTextWhileLoading
            iconLeading={CheckCircle}
          >
            {saving ? "Kaydediliyor..." : "Değişiklikleri Kaydet"}
          </Button>
        </>
      }
    >
      {/* Identity summary showing active role and organizational scope */}
      <div className="mb-5 flex items-center gap-3.5 rounded-xl bg-secondary p-3.5 ring-1 ring-secondary">
        <Avatar initials={getInitials(user?.full_name)} size="md" contrastBorder />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-primary">{user?.full_name}</div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <BadgeWithIcon iconLeading={ShieldTick} color="gray" type="modern" size="sm">
              {roleLabel}
            </BadgeWithIcon>
            <Badge color="gray" type="pill-color" size="sm">
              {scopeLabel}
            </Badge>
          </div>
        </div>
      </div>

      <form id="profile-settings-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-error_subtle bg-error-primary px-3.5 py-2.5 text-xs font-medium text-error-primary">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-fg-error-primary" />
            <span>{error}</span>
          </div>
        )}

        <Input
          label="Ad Soyad"
          type="text"
          isRequired
          size="md"
          icon={User01}
          value={fullName}
          onChange={setFullName}
          placeholder="Adınız ve soyadınız"
        />

        <Input
          label="E-posta"
          type="email"
          isRequired
          size="md"
          icon={Mail01}
          value={email}
          onChange={setEmail}
          placeholder="ornek@qsr.local"
        />

        {/* Optional password update section */}
        <div className="flex items-center gap-2.5 pt-1">
          <span className="text-xs font-semibold text-tertiary">Şifre Değiştir</span>
          <span className="flex-1 border-t border-secondary" />
          <span className="text-xs text-quaternary">İsteğe bağlı</span>
        </div>

        <Input
          label="Mevcut Şifre"
          type="password"
          autoComplete="current-password"
          size="md"
          icon={Lock01}
          inputClassName="pr-10 font-sans"
          value={currentPassword}
          onChange={setCurrentPassword}
          placeholder="••••••••"
        />

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Input
            label="Yeni Şifre"
            type="password"
            autoComplete="new-password"
            size="md"
            inputClassName="pr-10 font-sans"
            value={newPassword}
            onChange={setNewPassword}
            placeholder="En az 4 karakter"
          />
          <Input
            label="Yeni Şifre (Tekrar)"
            type="password"
            autoComplete="new-password"
            size="md"
            inputClassName="pr-10 font-sans"
            value={confirmPassword}
            onChange={setConfirmPassword}
            placeholder="Şifreyi tekrarlayın"
          />
        </div>
      </form>

      <div className="mt-5 flex items-center justify-between gap-3 rounded-xl bg-secondary_subtle px-3.5 py-2.5 ring-1 ring-secondary">
        <div className="min-w-0">
          <div className="text-xs font-medium text-primary">Uygulama Rehber Turu</div>
          <div className="text-[11px] text-tertiary">
            {workspace.is_demo_mode
              ? "Tüm rolleri ve ekranları adım adım tekrar gez"
              : "Kurulum adımlarını ve ekranları tekrar incele"}
          </div>
        </div>
        <Button
          color="secondary"
          size="xs"
          iconLeading={Compass03}
          onPress={() => {
            onClose();
            window.setTimeout(() => startTour(workspace.is_demo_mode ? "demo" : "fresh"), 220);
          }}
        >
          Turu Başlat
        </Button>
      </div>
    </AppModal>
  );
}

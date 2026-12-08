import React, { useMemo, useState } from 'react';
import { COUNTRIES, countryName } from '@/core/countries';
import { useTr } from '@/i18n';
import { PickItem, PickerField, PickerSheet } from './PickerSheet';

/** Country chooser covering every country, with names shown in the user's language. */
export function CountryField({ label, value, onChange }: { label: string; value: string; onChange: (code: string) => void }) {
  const { t, lang } = useTr();
  const [open, setOpen] = useState(false);
  const items: PickItem[] = useMemo(
    () =>
      COUNTRIES.map((c) => ({ value: c.code, label: countryName(c.code, lang), hint: c.currency, keywords: c.name }))
        .sort((a, b) => a.label.localeCompare(b.label, lang)),
    [lang],
  );
  return (
    <>
      <PickerField label={label} value={countryName(value, lang)} onPress={() => setOpen(true)} />
      <PickerSheet
        visible={open}
        title={t('onboarding.country')}
        items={items}
        selected={value}
        onSelect={(c) => {
          onChange(c);
          setOpen(false);
        }}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

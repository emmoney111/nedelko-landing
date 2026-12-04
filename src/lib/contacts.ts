import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';

export interface ContactsData {
  orgName: string;
  addrPyatigorsk: string;
  addrMinvody: string;
  phone1: string;
  phone2: string;
  email: string;
  hours: string;
  whatsapp: string;
  telegram: string;
  max: string;
}

export const DEFAULT_CONTACTS: ContactsData = {
  orgName: 'ИП «Неделько»',
  addrPyatigorsk: 'ул. Совхозная, 1',
  addrMinvody: 'Московская, 23',
  phone1: '+79280000000',
  phone2: '+79887419359',
  email: 'KMV-LOM@mail.ru',
  hours:
    'Пн–Пт 08:00–17:00, Сб 08:00–14:00, Вс — выходной',
  whatsapp: '+79280000000',
  telegram: '+79280000000',
  max: '+79887419359',
};

// Update the original labels without overriding later edits made in the admin.
const LEGACY_ADDRESSES = {
  addrPyatigorsk: 'г. Пятигорск, пос. Горячеводский, ул. Ленина 116А',
  addrMinvody: 'г. Минеральные Воды, ул. Московская 23',
};

function contactAddress(
  field: keyof typeof LEGACY_ADDRESSES,
  value: string | null
) {
  const address = value?.trim();
  return !address || address === LEGACY_ADDRESSES[field]
    ? DEFAULT_CONTACTS[field]
    : address;
}

type ContactRow = {
  id: string;
  org_name: string;
  addr_pyatigorsk: string;
  addr_minvody: string;
  phone1: string;
  phone2: string;
  email: string;
  hours: string;
  whatsapp: string;
  telegram: string;
  max: string;
  updated_at: string;
};

export function useContacts() {
  const [data, setData] = useState<ContactsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const { data: row, error: fetchError } = await supabase
        .from('contacts')
        .select('*')
        .limit(1)
        .maybeSingle();

      if (fetchError) {
        console.error(
          'Ошибка загрузки контактов:',
          fetchError
        );

        setError(fetchError.message);
        setData(null);
        return;
      }

      if (!row) {
        setData(null);
        return;
      }

      const contact = row as ContactRow;

      setData({
        orgName: contact.org_name ?? '',
        addrPyatigorsk: contactAddress('addrPyatigorsk', contact.addr_pyatigorsk),
        addrMinvody: contactAddress('addrMinvody', contact.addr_minvody),
        phone1: contact.phone1 ?? '',
        phone2: contact.phone2 ?? '',
        email: contact.email ?? '',
        hours: contact.hours ?? '',
        whatsapp: contact.whatsapp ?? '',
        telegram: contact.telegram ?? '',
        max: contact.max ?? '',
      });
    } catch (err) {
      console.error(
        'Неожиданная ошибка загрузки контактов:',
        err
      );

      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось загрузить контакты.'
      );

      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return {
    data,
    loading,
    error,
    reload: load,
  };
}

export async function updateContacts(
  data: ContactsData
) {
  const payload = {
    org_name: data.orgName,
    addr_pyatigorsk: data.addrPyatigorsk,
    addr_minvody: data.addrMinvody,
    phone1: data.phone1,
    phone2: data.phone2,
    email: data.email,
    hours: data.hours,
    whatsapp: data.whatsapp,
    telegram: data.telegram,
    max: data.max,
    updated_at: new Date().toISOString(),
  };

  const { data: existing, error: findError } =
    await supabase
      .from('contacts')
      .select('id')
      .limit(1)
      .maybeSingle();

  if (findError) {
    console.error(
      'Ошибка поиска контактов:',
      findError
    );

    throw findError;
  }

  if (existing?.id) {
    const { error: updateError } = await supabase
      .from('contacts')
      .update(payload)
      .eq('id', existing.id);

    if (updateError) {
      console.error(
        'Ошибка обновления контактов:',
        updateError
      );

      throw updateError;
    }

    return;
  }

  const { error: insertError } = await supabase
    .from('contacts')
    .insert(payload);

  if (insertError) {
    console.error(
      'Ошибка создания контактов:',
      insertError
    );

    throw insertError;
  }
}

import { useState } from 'react';
import {
  Phone,
  Save,
  Check,
  Building2,
  MapPin,
  Clock,
  MessageCircle,
  Send,
  Maximize2,
  Mail,
  AlertCircle,
} from 'lucide-react';
import AdminLayout from './AdminLayout';
import {
  DEFAULT_CONTACTS,
  type ContactsData,
  updateContacts,
  useContacts,
} from '../lib/contacts';
import {
  PICKUP_LOCATIONS,
  readHoursInputs,
  writeHoursInputs,
} from '../lib/opening-hours';

const FIELDS: {
  key: keyof ContactsData;
  label: string;
  icon: typeof Phone;
  placeholder: string;
}[] = [
  {
    key: 'orgName',
    label: 'Название организации',
    icon: Building2,
    placeholder: 'ИП «Неделько»',
  },
  {
    key: 'addrPyatigorsk',
    label: 'Адрес — Пятигорск',
    icon: MapPin,
    placeholder: DEFAULT_CONTACTS.addrPyatigorsk,
  },
  {
    key: 'addrMinvody',
    label: 'Адрес — Минеральные Воды',
    icon: MapPin,
    placeholder: DEFAULT_CONTACTS.addrMinvody,
  },
  {
    key: 'phone1',
    label: 'Телефон 1',
    icon: Phone,
    placeholder: '+7 962 025-55-56',
  },
  {
    key: 'phone2',
    label: 'Телефон 2',
    icon: Phone,
    placeholder: '+7 988 741-93-59',
  },
  {
    key: 'email',
    label: 'Email',
    icon: Mail,
    placeholder: 'KMV-LOM@mail.ru',
  },
  {
    key: 'whatsapp',
    label: 'WhatsApp',
    icon: MessageCircle,
    placeholder: '+7 961 484-34-63',
  },
  {
    key: 'telegram',
    label: 'Telegram',
    icon: Send,
    placeholder: '+7 962 025-55-56',
  },
  {
    key: 'max',
    label: 'MAX',
    icon: Maximize2,
    placeholder: '+7 962 025-55-56',
  },
];

export default function AdminContacts() {
  const { data, loading, error, reload } = useContacts();
  if (loading || error) {
    return (
      <AdminLayout>
        <p className="text-gray-300">{error ? 'Не удалось загрузить контакты.' : 'Загружаю контакты…'}</p>
        {error && <button className="mt-4 underline" onClick={reload}>Повторить</button>}
      </AdminLayout>
    );
  }
  return <ContactsForm initial={data ?? DEFAULT_CONTACTS} />;
}

function ContactsForm({ initial }: { initial: ContactsData }) {
  const [form, setForm] = useState(initial);
  const [hours, setHours] = useState(() => readHoursInputs(initial.hours));
  const [initialHours] = useState(() => readHoursInputs(initial.hours));
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (key: keyof ContactsData, value: string) => {
    setForm((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    setError('');

    try {
      const hoursChanged = PICKUP_LOCATIONS.some(({ id }) =>
        hours[id].week !== initialHours[id].week ||
        hours[id].exceptions !== initialHours[id].exceptions
      );
      await updateContacts({ ...form, hours: hoursChanged ? writeHoursInputs(hours) : initial.hours });
      setSaved(true);

      setTimeout(() => {
        setSaved(false);
      }, 2000);
    } catch (err) {
      console.error('Ошибка сохранения контактов:', err);

      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось сохранить контакты.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout>
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-accent-500 text-sm font-semibold uppercase tracking-wider mb-2">
            <Phone className="w-4 h-4" />
            Управление контактами
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">
            Контакты
          </h1>

          <p className="text-gray-400 mt-2">
            Изменения сохраняются в базе данных и будут видны всем посетителям.
          </p>
        </div>

        <button
          onClick={handleSave}
          disabled={saving}
          className={`inline-flex items-center gap-2 font-semibold px-6 py-3 rounded-xl transition hover:scale-105 disabled:opacity-50 disabled:hover:scale-100 ${
            saved
              ? 'bg-green-500 text-white'
              : 'bg-accent-500 hover:bg-accent-600 text-white'
          }`}
        >
          {saved ? (
            <Check className="w-5 h-5" />
          ) : (
            <Save className="w-5 h-5" />
          )}

          {saving
            ? 'Сохранение...'
            : saved
              ? 'Сохранено!'
              : 'Сохранить'}
        </button>
      </div>

      {error && (
        <div className="mb-6 flex items-start gap-3 bg-red-500/10 border border-red-500/30 text-red-400 px-4 py-3 rounded-xl text-sm">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />

          <div>
            <div className="font-semibold mb-1">
              Ошибка сохранения
            </div>

            <div>{error}</div>
          </div>
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-5">
        {FIELDS.map((field) => {
          const Icon = field.icon;

          return (
            <div
              key={field.key}
              className="bg-white/[0.04] border border-white/10 rounded-2xl p-5"
            >
              <label className="flex items-center gap-2 text-sm font-medium text-gray-300 mb-3">
                <Icon className="w-4 h-4 text-accent-500" />
                {field.label}
              </label>

              <input
                type="text"
                value={form[field.key]}
                placeholder={field.placeholder}
                onChange={(e) =>
                  handleChange(field.key, e.target.value)
                }
                className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-gray-600 focus:border-accent-500 focus:outline-none transition"
              />
            </div>
          );
        })}
      </div>

      <div className="mt-8">
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <Clock className="w-5 h-5 text-accent-500" />
          График пунктов
        </h2>
        <p className="mt-2 mb-4 text-sm text-gray-400">
          Время московское. Укажите все дни недели, а особые даты добавьте отдельно, по одной на строку.
        </p>

        <div className="grid gap-5 sm:grid-cols-2">
          {PICKUP_LOCATIONS.map(({ id, name }) => (
            <fieldset key={id} className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
              <legend className="px-1 text-sm font-semibold">{name}</legend>
              <label className="block text-sm text-gray-300">
                Обычная неделя
                <textarea
                  rows={3}
                  className="mt-2 w-full rounded-xl border border-white/10 bg-black/50 p-3 text-white"
                  value={hours[id].week}
                  placeholder={DEFAULT_CONTACTS.hours}
                  onChange={(e) => setHours({ ...hours, [id]: { ...hours[id], week: e.target.value } })}
                />
              </label>
              <label className="mt-3 block text-sm text-gray-300">
                Исключения по датам
                <textarea
                  rows={3}
                  className="mt-2 w-full rounded-xl border border-white/10 bg-black/50 p-3 text-white"
                  value={hours[id].exceptions}
                  placeholder={'31.12.2026 08:00–12:00\n01.01.2027 выходной'}
                  onChange={(e) => setHours({ ...hours, [id]: { ...hours[id], exceptions: e.target.value } })}
                />
              </label>
            </fieldset>
          ))}
        </div>
      </div>
    </AdminLayout>
  );
}

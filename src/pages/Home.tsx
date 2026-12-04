import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Recycle,
  Phone,
  Menu,
  X,
  TrendingUp,
  Scale,
  Wallet,
  ArrowRight,
  MapPin,
  Clock,
  MessageCircle,
  Send,
  HardHat,
  Cable,
  Battery,
  Anvil,
  CircleDollarSign,
  ShieldCheck,
  Award,
  ChevronDown,
  Mail,
  Maximize2,
} from 'lucide-react';

import BestPriceDialog from '../components/BestPriceDialog';
import VacanciesSection from '../components/VacanciesSection';
import { usePrices } from '../lib/prices';
import { openingStatus, parseSchedule, readHoursInputs } from '../lib/opening-hours';
import {
  DEFAULT_CONTACTS,
  type ContactsData,
  useContacts,
} from '../lib/contacts';
import type { PriceWithSubs } from '../lib/types';

export interface SettingsData {
  siteName: string;
  subtitle: string;
  seoTitle: string;
  seoDescription: string;
}

export const DEFAULT_SETTINGS: SettingsData = {
  siteName: 'ИП «Неделько»',
  subtitle:
    'Приём металлолома в Пятигорске и Минеральных Водах',
  seoTitle:
    'ИП «Неделько» — Приём металлолома в Пятигорске и Минеральных Водах',
  seoDescription:
    'ИП «Неделько» — приём металлолома в Пятигорске и Минеральных Водах. Высокие цены, честное взвешивание, моментальная оплата.',
};

const NAV = [
  { id: 'prices', label: 'Цены' },
  { id: 'materials', label: 'Материалы' },
  { id: 'advantages', label: 'Преимущества' },
  { id: 'contacts', label: 'Контакты' },
];

const MATERIALS = [
  {
    name: 'Чёрный лом',
    desc: 'Арматура, трубы, балки, листы',
    icon: Anvil,
  },
  {
    name: 'Медь',
    desc: 'Кабель, трубы, радиаторы',
    icon: CircleDollarSign,
  },
  {
    name: 'Латунь',
    desc: 'Детали, фитинги, сантехника',
    icon: CircleDollarSign,
  },
  {
    name: 'Алюминий',
    desc: 'Профиль, банки, рамы',
    icon: CircleDollarSign,
  },
  {
    name: 'Нержавейка',
    desc: 'Трубы, листы, пищевая сталь',
    icon: ShieldCheck,
  },
  {
    name: 'Кабель',
    desc: 'Силовой, медный, алюминиевый',
    icon: Cable,
  },
  {
    name: 'Аккумуляторы',
    desc: 'Авто, промышленные, АКБ',
    icon: Battery,
  },
];

const ADVANTAGES = [
  {
    icon: TrendingUp,
    title: 'Высокие цены',
    text: 'Лучшие цены в регионе. Ежедневно отслеживаем рынок.',
  },
  {
    icon: Scale,
    title: 'Честное взвешивание',
    text: 'Поверенные весы. Прозрачный процесс без обмана.',
  },
  {
    icon: Wallet,
    title: 'Моментальная оплата',
    text: 'Деньги сразу на карту без задержек.',
  },
];

const PRICE_ICONS = [
  CircleDollarSign,
  CircleDollarSign,
  CircleDollarSign,
  CircleDollarSign,
  CircleDollarSign,
  CircleDollarSign,
  CircleDollarSign,
  CircleDollarSign,
  CircleDollarSign,
  CircleDollarSign,
  CircleDollarSign,
  CircleDollarSign,
  CircleDollarSign,
  CircleDollarSign,
  CircleDollarSign,
  CircleDollarSign,
  Battery,
  Battery,
  Anvil,
];

function useReveal() {
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.12,
        rootMargin: '0px 0px -60px 0px',
      }
    );

    const elements =
      document.querySelectorAll('.reveal');

    elements.forEach((element) => {
      observer.observe(element);
    });

    return () => {
      observer.disconnect();
    };
  }, []);
}

function useActiveSection() {
  const [active, setActive] = useState('');

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActive(entry.target.id);
          }
        });
      },
      {
        rootMargin: '-40% 0px -55% 0px',
      }
    );

    NAV.forEach((item) => {
      const element = document.getElementById(item.id);

      if (element) {
        observer.observe(element);
      }
    });

    return () => {
      observer.disconnect();
    };
  }, []);

  return active;
}

function formatPhone(phone: string) {
  const digits = phone.replace(/\D/g, '');

  if (digits.length !== 11) {
    return phone;
  }

  const code = digits.slice(1, 4);
  const first = digits.slice(4, 7);
  const second = digits.slice(7, 9);
  const third = digits.slice(9, 11);

  return `+7 (${code}) ${first}-${second}-${third}`;
}

function cleanPhone(phone: string) {
  return phone.replace(/\D/g, '');
}

function Header({
  contacts,
  vacanciesPage = false,
}: {
  contacts: ContactsData;
  vacanciesPage?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const active = useActiveSection();

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 30);
    };

    window.addEventListener('scroll', onScroll);

    return () => {
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        scrolled
          ? 'bg-black/90 backdrop-blur-md border-b border-white/10 py-3'
          : 'bg-transparent py-5'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-4">
        <a
          href={vacanciesPage ? '/' : '#hero'}
          className="flex items-center gap-3 shrink-0 group"
        >
          <Recycle className="w-9 h-9 text-accent-500 group-hover:rotate-180 transition-transform duration-700" />

          <div className="leading-tight">
            <div className="font-display text-lg sm:text-xl font-bold tracking-wide text-white">
              {contacts.orgName}
            </div>

            <div className="text-[10px] sm:text-xs text-gray-400 tracking-wider uppercase">
              Пятигорск • Минеральные Воды
            </div>
          </div>
        </a>

        <nav className="hidden lg:flex items-center gap-1">
          {NAV.map((item) => (
            <a
              key={item.id}
              href={`${vacanciesPage ? '/' : ''}#${item.id}`}
              className={`px-2 py-2 rounded-lg text-sm font-medium transition-all duration-200 xl:px-4 ${
                active === item.id
                  ? 'text-accent-500 bg-accent-500/10'
                  : 'text-gray-300 hover:text-white hover:bg-white/5'
              }`}
            >
              {item.label}
            </a>
          ))}
          <Link to="/vacancies" aria-current={vacanciesPage ? 'page' : undefined}
            className={`px-2 py-2 rounded-lg text-sm font-medium hover:bg-white/5 xl:px-4 ${
              vacanciesPage ? 'text-accent-500' : 'text-gray-300'
            }`}>
            Вакансии
          </Link>
        </nav>

        <div className="flex items-center gap-3">
          <a
            href={`tel:${contacts.phone1}`}
            className="hidden sm:inline-flex items-center gap-2 bg-accent-500 hover:bg-accent-600 text-white font-semibold px-5 py-2.5 rounded-xl transition-all duration-200 hover:scale-105 hover:shadow-lg hover:shadow-accent-500/40"
          >
            <Phone className="w-4 h-4" />
            <span className="text-sm">Позвонить</span>
          </a>

          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            className="lg:hidden text-white p-2 rounded-lg hover:bg-white/10 transition"
            aria-label="Меню"
            aria-expanded={open}
          >
            {open ? (
              <X className="w-6 h-6" />
            ) : (
              <Menu className="w-6 h-6" />
            )}
          </button>
        </div>
      </div>

      <div
        className={`lg:hidden overflow-hidden transition-all duration-300 ${
          open
            ? 'max-h-96 opacity-100'
            : 'max-h-0 opacity-0'
        }`}
      >
        <nav className="px-4 pt-4 pb-6 flex flex-col gap-1 bg-black/95 backdrop-blur-md border-t border-white/10 mt-3">
          {NAV.map((item) => (
            <a
              key={item.id}
              href={`${vacanciesPage ? '/' : ''}#${item.id}`}
              onClick={() => setOpen(false)}
              className={`px-4 py-3 rounded-lg text-sm font-medium transition ${
                active === item.id
                  ? 'text-accent-500 bg-accent-500/10'
                  : 'text-gray-300 hover:text-white hover:bg-white/5'
              }`}
            >
              {item.label}
            </a>
          ))}
          <Link to="/vacancies" onClick={() => setOpen(false)} tabIndex={open ? undefined : -1}
            aria-current={vacanciesPage ? 'page' : undefined}
            className={`px-4 py-3 rounded-lg text-sm font-medium hover:bg-white/5 ${
              vacanciesPage ? 'text-accent-500' : 'text-gray-300'
            }`}>
            Вакансии
          </Link>

          <a
            href={`tel:${contacts.phone1}`}
            className="mt-2 inline-flex items-center justify-center gap-2 bg-accent-500 hover:bg-accent-600 text-white font-semibold px-5 py-3 rounded-xl transition"
          >
            <Phone className="w-4 h-4" />
            Позвонить
          </a>
        </nav>
      </div>
    </header>
  );
}

function Hero({
  contacts,
}: {
  contacts: ContactsData;
}) {
  return (
    <section
      id="hero"
      className="relative flex items-center overflow-hidden bg-zinc-950 pb-14 pt-28 lg:min-h-screen lg:pb-20"
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-grid opacity-25" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-black to-transparent" />

      <div className="relative z-10 mx-auto grid w-full max-w-7xl items-center gap-6 px-4 sm:gap-8 sm:px-6 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] lg:gap-10">
        <div className="contents sm:block sm:min-w-0 sm:max-w-3xl">
          <div className="order-1 min-w-0">
            <div className="inline-flex items-center gap-2 bg-accent-500/15 border border-accent-500/30 text-accent-400 px-4 py-2 rounded-full text-sm font-medium mb-6 animate-fade-in">
              <HardHat className="w-4 h-4" />
              Приём металлолома в КМВ
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.25rem] xl:text-6xl font-bold leading-[1.1] mb-6 animate-fade-up">
              {contacts.orgName} —{' '}
              <span className="text-gradient-accent">
                Приём металлолома
              </span>{' '}
              в Пятигорске и Минеральных Водах
            </h1>

            <p
              className="text-lg sm:text-xl text-gray-300 sm:mb-8 max-w-2xl animate-fade-up"
              style={{ animationDelay: '0.1s' }}
            >
              Принимаем чёрный и цветной металл по лучшим
              ценам в регионе. Честное взвешивание,
              моментальная оплата.
            </p>
          </div>

          <div
            className="hidden flex-wrap gap-3 mb-10 animate-fade-up sm:flex"
            style={{ animationDelay: '0.2s' }}
          >
            {[
              {
                icon: TrendingUp,
                text: 'Высокие цены',
              },
              {
                icon: Scale,
                text: 'Честное взвешивание',
              },
              {
                icon: Wallet,
                text: 'Моментальная оплата',
              },
            ].map((feature) => (
              <div
                key={feature.text}
                className="flex items-center gap-2 bg-white/5 backdrop-blur-sm border border-white/10 px-4 py-2.5 rounded-xl"
              >
                <feature.icon className="w-5 h-5 text-accent-500" />

                <span className="text-sm font-medium text-gray-200">
                  {feature.text}
                </span>
              </div>
            ))}
          </div>

          <div
            className="order-3 flex flex-col gap-4 animate-fade-up sm:flex-row"
            style={{ animationDelay: '0.3s' }}
          >
            <a
              href={`tel:${contacts.phone1}`}
              className="inline-flex items-center justify-center gap-2 bg-accent-500 hover:bg-accent-600 text-white font-semibold px-8 py-4 rounded-xl text-lg transition-all duration-200 hover:scale-105 hover:shadow-xl hover:shadow-accent-500/40"
            >
              <Phone className="w-5 h-5" />
              Позвонить
            </a>

            <a
              href="#prices"
              className="inline-flex items-center justify-center gap-2 border-2 border-white/30 hover:border-accent-500 hover:text-accent-500 text-white font-semibold px-8 py-4 rounded-xl text-lg transition-all duration-200 hover:scale-105"
            >
              Актуальные цены
              <ArrowRight className="w-5 h-5" />
            </a>
          </div>
        </div>

        <div className="order-2 grid min-w-0 grid-cols-2 gap-2 sm:order-none sm:gap-3">
          <figure className="relative isolate min-w-0 overflow-hidden rounded-xl border border-white/10 bg-zinc-900 shadow-xl sm:rounded-2xl">
            <img
              src="/hero-minvody.jpg"
              alt="Въезд в пункт приёма в Минеральных Водах: ворота под красной вывеской"
              width={1280}
              height={960}
              fetchPriority="high"
              decoding="async"
              className="aspect-[3/2] w-full object-cover object-[72%_50%] lg:aspect-[5/6]"
            />
            <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-2.5 pb-2 pt-6 text-xs font-medium text-white sm:px-4 sm:pb-3 sm:text-sm">
              Минеральные Воды
            </figcaption>
          </figure>
          <figure className="relative isolate min-w-0 overflow-hidden rounded-xl border border-white/10 bg-zinc-900 shadow-xl sm:rounded-2xl">
            <img
              src="/hero-scrap-yard.webp"
              alt="Зимняя площадка приёма металлолома: подъезд и ворота склада"
              width={1536}
              height={1024}
              decoding="async"
              className="aspect-[3/2] w-full object-cover lg:aspect-[5/6]"
            />
            <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-2.5 pb-2 pt-6 text-xs font-medium text-white sm:px-4 sm:pb-3 sm:text-sm">
              Пятигорск
            </figcaption>
          </figure>
        </div>
      </div>

      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-10 hidden lg:block">
        <div className="w-6 h-10 border-2 border-white/30 rounded-full flex justify-center pt-2">
          <div className="w-1 h-2 bg-accent-500 rounded-full animate-bounce" />
        </div>
      </div>
    </section>
  );
}

function PricesAndMaterials({
  prices,
  loading,
  error,
}: {
  prices: PriceWithSubs[];
  loading: boolean;
  error: string | null;
}) {
  const [expanded, setExpanded] = useState<number | null>(
    null
  );

  const toggle = (index: number) => {
    setExpanded((current) =>
      current === index ? null : index
    );
  };

  return (
    <section
      id="prices"
      className="relative py-20 sm:py-28 bg-grid"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="grid lg:grid-cols-2 gap-10 lg:gap-12">
          <div
            id="prices-block"
            className="reveal"
          >
            <div className="inline-flex items-center gap-2 text-accent-500 text-sm font-semibold uppercase tracking-wider mb-3">
              <TrendingUp className="w-4 h-4" />
              Прайс-лист
            </div>

            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold mb-8">
              Актуальные{' '}
              <span className="text-gradient-accent">
                цены
              </span>
            </h2>

            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <BestPriceDialog />
              <a
                href="https://max.ru/join/6Vb5TMn89NPxruSRJG4lBr4Ijz3bpZ75YCsmbvxtTJw"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-sky-400/50 bg-sky-400/10 px-4 py-3 font-semibold text-sky-200 transition hover:bg-sky-400/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 sm:w-auto"
              >
                <MessageCircle className="h-5 w-5" aria-hidden="true" />
                Мы в MAX
              </a>
            </div>

            <div className="bg-gradient-to-br from-white/[0.07] to-white/[0.02] border border-white/10 rounded-2xl overflow-hidden">
              {loading && (
                <div className="px-6 py-10 text-center text-gray-400">
                  Загрузка цен…
                </div>
              )}

              {error && !loading && (
                <div className="px-6 py-10 text-center text-red-400">
                  Не удалось загрузить цены. Попробуйте
                  позже.
                </div>
              )}

              {!loading &&
                !error &&
                prices.map((item, index) => {
                  const Icon =
                    PRICE_ICONS[
                      index % PRICE_ICONS.length
                    ];

                  const hasSubItems =
                    Array.isArray(item.subItems) &&
                    item.subItems.length > 0;

                  const isOpen = expanded === index;

                  return (
                    <div
                      key={item.id}
                      className={`transition-colors ${
                        index !== prices.length - 1
                          ? 'border-b border-white/5'
                          : ''
                      }`}
                    >
                      <div
                        className={`flex items-center justify-between px-5 sm:px-6 py-4 sm:py-5 transition-colors ${
                          hasSubItems
                            ? 'cursor-pointer hover:bg-accent-500/5'
                            : 'hover:bg-accent-500/5'
                        }`}
                        onClick={() => {
                          if (hasSubItems) {
                            toggle(index);
                          }
                        }}
                      >
                        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-accent-500/15 flex items-center justify-center shrink-0">
                            <Icon className="w-5 h-5 sm:w-6 sm:h-6 text-accent-500" />
                          </div>

                          <span className="font-medium text-base sm:text-lg text-gray-100">
                            {item.name}
                          </span>

                          {hasSubItems && (
                            <ChevronDown
                              className={`w-5 h-5 text-gray-400 transition-transform duration-300 shrink-0 ${
                                isOpen
                                  ? 'rotate-180'
                                  : ''
                              }`}
                            />
                          )}
                        </div>

                        <div className="text-right shrink-0 ml-3">
                          <span className="font-display text-2xl sm:text-3xl font-bold text-accent-500">
                            {item.price}
                          </span>

                          <span className="text-sm text-gray-400 ml-1">
                            {item.unit}
                          </span>
                        </div>
                      </div>

                      {hasSubItems && (
                        <div
                          className={`overflow-hidden transition-all duration-300 ${
                            isOpen
                              ? 'max-h-96 opacity-100'
                              : 'max-h-0 opacity-0'
                          }`}
                        >
                          <div className="pl-12 sm:pl-16 pr-5 sm:pr-6 pb-3 pt-1 space-y-1">
                            {item.subItems.map(
                              (subItem) => (
                                <div
                                  key={subItem.id}
                                  className="flex items-center justify-between py-2 px-3 rounded-lg bg-black/30 border border-white/5"
                                >
                                  <span className="text-sm text-gray-300">
                                    {subItem.name}
                                  </span>

                                  <span className="font-display text-base font-bold text-accent-400">
                                    {subItem.price}

                                    <span className="text-xs text-gray-500 ml-1">
                                      ₽/кг
                                    </span>
                                  </span>
                                </div>
                              )
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

              {!loading &&
                !error &&
                prices.length === 0 && (
                  <div className="px-6 py-10 text-center text-gray-400">
                    Цены пока не добавлены.
                  </div>
                )}
            </div>

            <p className="mt-4 text-sm text-gray-500 flex items-start gap-2">
              <Clock className="w-4 h-4 mt-0.5 shrink-0 text-accent-500/70" />

              <span>
                Цены обновляются ежедневно. Итоговая стоимость
                зависит от чистоты и объёма металла. Позвоните
                для уточнения.
              </span>
            </p>
          </div>

          <div
            id="materials"
            className="reveal"
            style={{ transitionDelay: '0.15s' }}
          >
            <div className="inline-flex items-center gap-2 text-accent-500 text-sm font-semibold uppercase tracking-wider mb-3">
              <Recycle className="w-4 h-4" />
              Что принимаем
            </div>

            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold mb-8">
              Принимаемые{' '}
              <span className="text-gradient-accent">
                материалы
              </span>
            </h2>

            <div className="grid sm:grid-cols-2 gap-4">
              {MATERIALS.map((material) => (
                <div
                  key={material.name}
                  className="group bg-white/[0.04] border border-white/10 rounded-2xl p-5 transition-all duration-300 hover:bg-accent-500/10 hover:border-accent-500/40 hover:-translate-y-1"
                >
                  <div className="w-12 h-12 rounded-xl bg-accent-500/15 group-hover:bg-accent-500 group-hover:rotate-6 flex items-center justify-center mb-4 transition-all duration-300">
                    <material.icon className="w-6 h-6 text-accent-500 group-hover:text-white transition-colors" />
                  </div>

                  <h3 className="font-semibold text-lg mb-1 text-white">
                    {material.name}
                  </h3>

                  <p className="text-sm text-gray-400">
                    {material.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Advantages() {
  return (
    <section
      id="advantages"
      className="relative py-20 sm:py-28 overflow-hidden"
    >
      <div className="absolute inset-0 bg-gradient-to-b from-black via-accent-900/5 to-black" />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-14 reveal">
          <div className="inline-flex items-center gap-2 text-accent-500 text-sm font-semibold uppercase tracking-wider mb-3">
            <Award className="w-4 h-4" />
            Почему мы
          </div>

          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold">
            Наши{' '}
            <span className="text-gradient-accent">
              преимущества
            </span>
          </h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {ADVANTAGES.map((advantage, index) => (
            <div
              key={advantage.title}
              className="reveal group relative bg-white/[0.04] border border-white/10 rounded-2xl p-6 sm:p-7 transition-all duration-300 hover:bg-white/[0.07] hover:border-accent-500/30 hover:-translate-y-1.5"
              style={{
                transitionDelay: `${index * 0.08}s`,
              }}
            >
              <div className="absolute top-0 right-0 w-24 h-24 bg-accent-500/5 rounded-full blur-2xl group-hover:bg-accent-500/15 transition-colors" />

              <div className="relative">
                <div className="w-14 h-14 rounded-2xl bg-accent-500/15 group-hover:bg-accent-500 flex items-center justify-center mb-5 transition-all duration-300 group-hover:scale-110">
                  <advantage.icon className="w-7 h-7 text-accent-500 group-hover:text-white transition-colors" />
                </div>

                <h3 className="font-display text-xl font-bold mb-2 text-white">
                  {advantage.title}
                </h3>

                <p className="text-gray-400 text-sm leading-relaxed">
                  {advantage.text}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function MiniMap({
  label,
  orgId,
}: {
  label: string;
  orgId: string;
}) {
  const src = `https://yandex.ru/map-widget/v1/?z=17&ol=biz&oid=${orgId}`;

  return (
    <div className="rounded-xl overflow-hidden border border-white/10 h-44 sm:h-48 bg-gray-900">
      <iframe
        title={`Яндекс Карты: ${label}`}
        src={src}
        className="w-full h-full border-0"
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
}

function Contacts({
  contacts,
  hoursAvailable,
}: {
  contacts: ContactsData;
  hoursAvailable: boolean;
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: number;
    const arm = () => {
      timer = window.setTimeout(() => {
        setNow(new Date());
        arm();
      }, 60_000 - (Date.now() % 60_000));
    };
    const refresh = () => setNow(new Date());
    arm();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  const hours = readHoursInputs(hoursAvailable ? contacts.hours : '');
  const addresses = [
    {
      city: 'Пятигорск',
      addr: contacts.addrPyatigorsk,
      status: openingStatus(parseSchedule(hours.pyatigorsk), now),
      orgId: '102342237912',
      destination: '44.026777,43.118941',
    },
    {
      city: 'Минеральные Воды',
      addr: contacts.addrMinvody,
      status: openingStatus(parseSchedule(hours.minvody), now),
      orgId: '146791875135',
      destination: '44.230487,43.122200',
    },
  ];

  return (
    <section
      id="contacts"
      className="relative py-20 sm:py-28"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-14 reveal">
          <div className="inline-flex items-center gap-2 text-accent-500 text-sm font-semibold uppercase tracking-wider mb-3">
            <MapPin className="w-4 h-4" />
            Контакты
          </div>

          <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold">
            Где нас{' '}
            <span className="text-gradient-accent">
              найти
            </span>
          </h2>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 reveal">
            <div className="grid sm:grid-cols-2 gap-6">
              {addresses.map((address) => (
                <div
                  key={address.city}
                  className="bg-white/[0.04] border border-white/10 rounded-2xl p-6 transition-all duration-300 hover:border-accent-500/30"
                >
                  <div className="flex items-center gap-2 mb-3">
                    <MapPin className="w-5 h-5 text-accent-500" />

                    <h3 className="font-display text-xl font-bold text-white">
                      {address.city}
                    </h3>
                  </div>

                  <p className="text-gray-400 text-sm mb-2">
                    {address.addr}
                  </p>

                  <p className={`mb-4 inline-flex max-w-full items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ${
                    address.status.state === 'open'
                      ? 'bg-green-500/[0.15] text-green-200'
                      : 'bg-white/10 text-gray-200'
                  }`}>
                    <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${
                      address.status.state === 'open' ? 'bg-green-400' : 'bg-gray-400'
                    }`} />
                    {address.status.label}
                  </p>

                  <MiniMap
                    label={`${address.city}, ${address.addr}`}
                    orgId={address.orgId}
                  />

                  <div className="flex flex-col sm:flex-row gap-3 mt-4">
                    <a
                      href={`https://yandex.ru/maps/?rtext=~${encodeURIComponent(
                        address.destination
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-2 bg-accent-500 hover:bg-accent-600 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition hover:scale-105"
                    >
                      <MapPin className="w-4 h-4" />
                      Построить маршрут
                    </a>

                    <a
                      href={`tel:${contacts.phone1}`}
                      className="flex-1 inline-flex items-center justify-center gap-2 border border-white/20 hover:border-accent-500 hover:text-accent-500 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition"
                    >
                      <Phone className="w-4 h-4" />
                      Позвонить
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div
            className="flex flex-col gap-6 reveal"
            style={{ transitionDelay: '0.15s' }}
          >
            <div className="bg-white/[0.04] border border-white/10 rounded-2xl p-6">
              <div className="flex items-center gap-2 mb-4">
                <Phone className="w-5 h-5 text-accent-500" />

                <h3 className="font-display text-xl font-bold text-white">
                  Контакты
                </h3>
              </div>

              <a
                href={`tel:${contacts.phone1}`}
                className="block font-display text-2xl font-bold text-white hover:text-accent-500 transition mb-2"
              >
                {formatPhone(contacts.phone1)}
              </a>

              <a
                href={`tel:${contacts.phone2}`}
                className="block font-display text-2xl font-bold text-white hover:text-accent-500 transition mb-3"
              >
                {formatPhone(contacts.phone2)}
              </a>

              <a
                href={`mailto:${contacts.email}`}
                className="flex items-center gap-2 text-gray-300 hover:text-accent-500 transition mb-4"
              >
                <Mail className="w-4 h-4 text-accent-500" />
                {contacts.email}
              </a>

              <div className="flex flex-wrap gap-3">
                <a
                  href={`https://wa.me/${cleanPhone(
                    contacts.whatsapp
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 flex items-center justify-center gap-2 bg-[#25D366]/15 hover:bg-[#25D366] text-[#25D366] hover:text-white text-sm font-semibold px-3 py-3 rounded-xl transition hover:scale-105"
                >
                  <MessageCircle className="w-5 h-5" />
                  <span className="hidden sm:inline">
                    WhatsApp
                  </span>
                </a>

                <a
                  href={`https://t.me/${cleanPhone(
                    contacts.telegram
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 flex items-center justify-center gap-2 bg-[#229ED9]/15 hover:bg-[#229ED9] text-[#229ED9] hover:text-white text-sm font-semibold px-3 py-3 rounded-xl transition hover:scale-105"
                >
                  <Send className="w-5 h-5" />
                  <span className="hidden sm:inline">
                    Telegram
                  </span>
                </a>

                <a
                  href={`https://max.ru/${cleanPhone(
                    contacts.max
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-orange-500/20 to-amber-500/20 hover:from-orange-500 hover:to-amber-500 text-orange-400 hover:text-white text-sm font-semibold px-3 py-3 rounded-xl transition hover:scale-105"
                >
                  <Maximize2 className="w-5 h-5" />
                  <span className="hidden sm:inline">
                    MAX
                  </span>
                </a>

                <a
                  href={`tel:${contacts.phone1}`}
                  className="flex-1 flex items-center justify-center gap-2 bg-accent-500/15 hover:bg-accent-500 text-accent-500 hover:text-white text-sm font-semibold px-3 py-3 rounded-xl transition hover:scale-105"
                >
                  <Phone className="w-5 h-5" />
                  <span className="hidden sm:inline">
                    Звонок
                  </span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const METAL_PHOTOS = [
  { title: 'Медь', position: '0% 0%' },
  { title: 'Алюминий', position: '100% 0%' },
  { title: 'Латунь', position: '0% 100%' },
  { title: 'Чёрный лом', position: '100% 100%' },
] as const;

function CTA({
  contacts,
}: {
  contacts: ContactsData;
}) {
  const [paused, setPaused] = useState(false);

  return (
    <section aria-labelledby="scrap-cta-title" className="border-t border-white/10 bg-zinc-950">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="scrap-cta-title" className="font-display text-2xl font-bold text-white sm:text-3xl">
              Готовы сдать металлолом?
            </h2>
            <p className="mt-1.5 text-sm text-gray-400 sm:text-base">Уточните актуальную цену перед поездкой.</p>
          </div>
          <a
            href={`tel:${contacts.phone1}`}
            aria-label={`Позвонить: ${formatPhone(contacts.phone1)}`}
            className="inline-flex items-center gap-2 rounded-xl bg-accent-500 px-4 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-accent-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-400"
          >
            <Phone className="h-4 w-4" aria-hidden="true" />
            {formatPhone(contacts.phone1)}
          </a>
        </div>

        <div className="metal-gallery-viewport">
          <div className="metal-gallery-track" style={{ animationPlayState: paused ? 'paused' : 'running' }}>
            {[0, 1].map((copy) => (
              <ul
                key={copy}
                aria-label={copy === 0 ? 'Какие металлы принимаем' : undefined}
                aria-hidden={copy === 1 ? true : undefined}
                className={copy === 0 ? 'metal-gallery-group' : 'metal-gallery-group metal-gallery-copy'}
              >
                {METAL_PHOTOS.map((metal) => (
                  <li
                    key={metal.title}
                    className="metal-gallery-photo relative isolate overflow-hidden rounded-xl border border-white/10 bg-zinc-900"
                    style={{ backgroundPosition: metal.position }}
                  >
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 to-transparent px-3 pb-2.5 pt-5 text-xs font-semibold text-white sm:text-sm">
                      {metal.title}
                    </span>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>
        <div className="mt-1 flex justify-end motion-reduce:hidden">
          <button
            type="button"
            onClick={() => setPaused((value) => !value)}
            className="min-h-11 rounded px-2 text-xs text-gray-400 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-400"
          >
            {paused ? 'Продолжить прокрутку' : 'Пауза прокрутки'}
          </button>
        </div>
      </div>
    </section>
  );
}

function Footer({
  contacts,
}: {
  contacts: ContactsData;
}) {
  return (
    <footer className="bg-black border-t border-white/10 py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <Recycle className="w-7 h-7 text-accent-500" />

            <div>
              <div className="font-display font-bold text-white">
                © 2024 {contacts.orgName}
              </div>

              <div className="text-xs text-gray-500">
                Приём металлолома
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-accent-500 font-medium">
            <ShieldCheck className="w-5 h-5" />

            <span>
              Работаем честно и прозрачно!
            </span>
          </div>

          <div className="flex items-center gap-3">
            <a
              href={`tel:${contacts.phone1}`}
              className="text-gray-400 hover:text-accent-500 transition"
              aria-label="Позвонить"
            >
              <Phone className="w-5 h-5" />
            </a>

            <a
              href={`mailto:${contacts.email}`}
              className="text-gray-400 hover:text-accent-500 transition"
              aria-label="Email"
            >
              <Mail className="w-5 h-5" />
            </a>

            <a
              href={`https://wa.me/${cleanPhone(
                contacts.whatsapp
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-gray-400 hover:text-[#25D366] transition"
              aria-label="WhatsApp"
            >
              <MessageCircle className="w-5 h-5" />
            </a>

            <a
              href={`https://t.me/${cleanPhone(
                contacts.telegram
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-gray-400 hover:text-[#229ED9] transition"
              aria-label="Telegram"
            >
              <Send className="w-5 h-5" />
            </a>

            <a
              href={`https://max.ru/${cleanPhone(
                contacts.max
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-gray-400 hover:text-orange-400 transition"
              aria-label="MAX"
            >
              <Maximize2 className="w-5 h-5" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default function Home() {
  useReveal();

  const {
    status: pricesStatus,
    data: prices,
    error: pricesError,
  } = usePrices();

  const {
    data: contactsFromDb,
    loading: contactsLoading,
    error: contactsError,
  } = useContacts();

  const contacts =
    contactsFromDb ?? DEFAULT_CONTACTS;

  return (
    <div className="min-h-screen bg-black text-white overflow-x-hidden">
      <Header contacts={contacts} />

      <main>
        <Hero contacts={contacts} />

        <PricesAndMaterials
          prices={prices ?? []}
          loading={pricesStatus === 'loading'}
          error={pricesError}
        />

        <Advantages />

        <Contacts contacts={contacts} hoursAvailable={!contactsLoading && !contactsError} />

        <CTA contacts={contacts} />
      </main>

      <Footer contacts={contacts} />

      {contactsLoading && (
        <div className="fixed bottom-4 right-4 z-50 bg-black/80 border border-white/10 rounded-lg px-3 py-2 text-xs text-gray-400">
          Загрузка контактов…
        </div>
      )}

      {contactsError && (
        <div className="fixed bottom-4 right-4 z-50 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2 text-xs text-red-400">
          Не удалось загрузить контакты
        </div>
      )}
    </div>
  );
}


export function VacanciesPage() {
  const { data } = useContacts();
  const contacts = data ?? DEFAULT_CONTACTS;
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-black text-white">
      <Header contacts={contacts} vacanciesPage />
      <main className="flex-1 pt-24">
        <VacanciesSection phone={cleanPhone(contacts.phone1)} />
      </main>
      <Footer contacts={contacts} />
    </div>
  );
}

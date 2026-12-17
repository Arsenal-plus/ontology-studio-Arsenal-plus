import {
  type LucideIcon,
  AppWindow,
  BadgeCheck,
  BadgePercent,
  Barcode,
  BookMarked,
  BookOpen,
  Bot,
  Box,
  Boxes,
  BrainCircuit,
  BriefcaseBusiness,
  Bug,
  Building2,
  CalendarDays,
  Car,
  CircleHelp,
  ClipboardCheck,
  ClipboardList,
  Clock,
  CodeXml,
  Contact,
  Cpu,
  CreditCard,
  Database,
  Eye,
  Factory,
  FileChartColumn,
  FileCheck,
  FileSpreadsheet,
  FileText,
  Fingerprint,
  FlaskConical,
  Folder,
  FolderKanban,
  Funnel,
  Gauge,
  Gavel,
  GitBranch,
  Globe,
  GraduationCap,
  Handshake,
  HardDrive,
  Headset,
  HeartPulse,
  History,
  House,
  IdCard,
  Image,
  KeyRound,
  Landmark,
  Laptop,
  Layers3,
  Lightbulb,
  Link2,
  ListChecks,
  ListTodo,
  Mail,
  MapPin,
  Megaphone,
  MessageSquareText,
  MessagesSquare,
  Microscope,
  Milestone,
  Monitor,
  Network,
  Newspaper,
  NotebookText,
  Package,
  PackageOpen,
  Phone,
  Plug,
  Printer,
  Radio,
  ReceiptText,
  Route,
  Router,
  Scale,
  SearchCheck,
  Server,
  Settings,
  Shapes,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  SquareChartGantt,
  Store,
  TableProperties,
  Tag,
  Target,
  TestTubeDiagonal,
  TextQuote,
  TriangleAlert,
  Truck,
  UserRound,
  UsersRound,
  Wallet,
  Warehouse,
  Waypoints,
  Workflow,
  Wrench,
} from "lucide-react";
import { local, norm } from "./graph";

type GlyphStyle = { Icon: LucideIcon; tone: "blue" | "slate" | "cyan" };
const labels = new Map<string, GlyphStyle>();
let longest = 1;

// Index whole words and common phrases once, outside React's render loop.
function add(Icon: LucideIcon, tone: GlyphStyle["tone"], aliases: string) {
  const style = { Icon, tone };
  for (const key of aliases.split("|")) {
    labels.set(key, style);
    longest = Math.max(longest, key.split(" ").length);
  }
}

// Организации, люди и роли
add(
  Building2,
  "slate",
  "компания|компании|заказчик|заказчики|клиент|клиенты|организация|организации|холдинг|учреждение|корпорация|юридические лица|контрагент|контрагенты|предприятие|предприятия|юрлицо|юридическое лицо|company|companies|client|clients|customer|customers|organization|organisation|enterprise|counterparty",
);
add(
  UsersRound,
  "cyan",
  "команда|команды|коллектив|персонал|группа|группы|рабочая группа|сотрудники|участники|team|teams|staff|group|groups|people|employees",
);
add(
  UserRound,
  "slate",
  "человек|лицо|физлицо|персона|пользователь|пользователи|персона покупателя|участник|покупатель|покупатели|автор|участие|проверяющий|согласующий|потребитель|потребители|инициатор|представитель|субъект|физическое лицо|респондент|респонденты|person|individual|user|users|buyer|respondent|participant|author",
);
add(
  IdCard,
  "cyan",
  "сотрудник|работник|специалист|менеджер|маркетолог|эксперт|руководитель|исполнитель|ответственный|employee|manager|expert|worker|specialist",
);
add(
  BriefcaseBusiness,
  "slate",
  "должность|должности|профессия|вакансия|вакансии|job|job title|occupation|vacancy",
);
add(
  Contact,
  "blue",
  "контакт|контакты|контактное лицо|contact|contacts|contact person",
);
add(
  KeyRound,
  "slate",
  "роль|роли|учетная запись|аккаунт|account|user account|право|права|доступ|полномочие|разрешение|role|roles|permission|permissions|access|credential",
);
add(
  Network,
  "blue",
  "отдел|отделы|подразделение|подразделения|филиал|филиалы|департамент|организационная структура|организационная единица|бизнес единица|оргструктура|department|division|branch|business unit|org unit",
);
add(
  Handshake,
  "cyan",
  "партнер|партнеры|сделка|сделки|сотрудничество|взаимодействие|посредник|дилер|partner|partners|deal|deals|partnership|interaction",
);
add(
  GraduationCap,
  "blue",
  "студент|обучение|курс|курсы|квалификация|образование|навык|навыки|student|course|training|skill|skills|education",
);
add(
  Headset,
  "cyan",
  "поддержка|обращение|обращения|заявка в поддержку|тикет|ticket|support|support request|help desk",
);

// Закупки, торговля, логистика и финансы
add(
  ShoppingBag,
  "blue",
  "закупка|закупки|заказ|заказы|закупочная процедура|процедура закупки|госзакупка|госзакупки|purchase|purchases|procurement|order|orders|purchase order|sales order",
);
add(
  Gavel,
  "slate",
  "тендер|тендеры|аукцион|торги|конкурс|тендерная процедура|tender|auction|bid",
);
add(
  ClipboardList,
  "blue",
  "заявка|заявки|запрос|запросы|потребность в закупке|request|requests|requisition|rfq|rfp",
);
add(
  Truck,
  "cyan",
  "поставщик|поставщики|поставщик услуг|поставка|поставки|доставка|доставки|отгрузка|отгрузки|перевозчик|груз|логистика|supplier|suppliers|vendor|delivery|shipment|shipping|logistics|carrier",
);
add(
  Package,
  "blue",
  "товар|товары|продукт|продукты|продукция|модель товара|модель продукта|изделие|изделия|номенклатура|комплект|материал|материалы|product|products|item|items|goods|package|material",
);
add(
  PackageOpen,
  "cyan",
  "позиция|позиции|позиция заказа|заказанная позиция|позиция закупки|позиция договора|товарная позиция|строка заказа|партия|лот|line item|order line|order item|purchase item|batch|lot",
);
add(
  Barcode,
  "slate",
  "артикул|штрихкод|код товара|штрих код|серийный номер|sku|barcode|serial number",
);
add(
  Wrench,
  "cyan",
  "услуга|услуги|сервисное обслуживание|ремонт|работа|работы|service|services|maintenance|repair",
);
add(
  Factory,
  "slate",
  "производитель|производители|производство|завод|фабрика|изготовитель|бренд|вендор|manufacturer|factory|production|brand",
);
add(
  Warehouse,
  "blue",
  "склад|склады|хранилище|распределительный центр|warehouse|warehouses|depot",
);
add(
  Boxes,
  "cyan",
  "остаток|остатки|запас|запасы|складские остатки|остаток товара|резерв|движение товара|inventory|stock|stock level|reserve",
);
add(
  Store,
  "blue",
  "магазин|магазины|торговая точка|маркетплейс|витрина|рынок|рынки|интернет магазин|shop|store|market|marketplace",
);
add(
  BookOpen,
  "slate",
  "каталог|каталоги|справочник|справочники|прайс лист|каталог товаров|catalog|catalogue|directory|price list",
);
add(
  Tag,
  "blue",
  "цена|цены|стоимость|ценник|тариф|тарифы|себестоимость|price|prices|cost|rate|tariff",
);
add(
  BadgePercent,
  "cyan",
  "скидка|скидки|наценка|бонус|налог|ндс|маржа|discount|tax|margin|vat",
);
add(
  Wallet,
  "slate",
  "бюджет|бюджеты|финансы|расход|расходы|затраты|доход|доходы|прибыль|выручка|budget|expense|revenue|profit|income",
);
add(
  CreditCard,
  "blue",
  "оплата|платеж|платежи|транзакция|транзакции|платежное поручение|банковская карта|payment|payments|transaction|transactions",
);
add(
  ReceiptText,
  "cyan",
  "счет|счета|счет фактура|счет на оплату|чек|накладная|invoice|invoices|receipt|bill",
);
add(
  Landmark,
  "slate",
  "банк|банки|банковский счет|расчетный счет|реквизиты|bank|bank account|bank details",
);

// Исследования, маркетинг и продажи
add(
  Layers3,
  "blue",
  "категория|категории|сегмент|сегменты|микросегмент|микросегменты|классификатор|ниша|category|categories|segment|segments|microsegment|classification",
);
add(
  Target,
  "cyan",
  "цель|цели|аудитория|целевая аудитория|целевая группа|группа клиентов|портрет покупателя|лицо принимающее решение|лпр|портрет клиента|профиль клиента|целевое действие|ца|icp|audience|target|goal|goals|persona|customer profile",
);
add(
  Lightbulb,
  "blue",
  "гипотеза|гипотезы|предположение|допущение|идея|идеи|инсайт|инсайты|hypothesis|hypotheses|idea|insight",
);
add(
  TestTubeDiagonal,
  "cyan",
  "тест|тесты|тестирование|тест кейс|тестовый сценарий|испытание|испытания|эксперимент|эксперименты|test|tests|testing|experiment|experiments|trial",
);
add(
  FlaskConical,
  "blue",
  "проверка гипотезы|проверка гипотез|валидация гипотезы|гипотезный эксперимент|hypothesis test|hypothesis testing|hypothesis validation",
);
add(
  SearchCheck,
  "slate",
  "проверка|проверки|валидация|верификация|аудит|экспертиза|validation|verification|check|inspection|audit",
);
add(
  ClipboardCheck,
  "blue",
  "результат|результаты|результат проверки|результат теста|итог|итоги|вывод|выводы|заключение|result|results|outcome|findings|conclusion",
);
add(
  Microscope,
  "cyan",
  "исследование|исследования|рыночное исследование|анализ|аналитика|исследование рынка|research|study|survey|analysis",
);
add(
  CircleHelp,
  "blue",
  "вопрос|вопросы|запрос покупателя|исследовательский вопрос|задача покупателя|клиентская потребность|проблема|проблемы|потребность|потребности|боль|барьер|возражение|question|questions|problem|need|needs|pain point|objection",
);
add(
  Eye,
  "slate",
  "наблюдение|наблюдения|мониторинг|сигнал|сигналы|внутреннее наблюдение|observation|observations|monitoring|signal",
);
add(
  BadgeCheck,
  "cyan",
  "доказательство|доказательства|подтверждение|факт|факты|свидетельство|evidence|proof|fact|facts|confirmation",
);
add(
  Scale,
  "slate",
  "альтернатива|альтернативы|сравнение|конкурент|конкуренты|критерий|критерии|вариант|варианты|alternative|alternatives|comparison|competitor|criterion|criteria|option",
);
add(
  GitBranch,
  "blue",
  "выбор|решение|решения|эпизод выбора|сценарий выбора|decision|choice|choice episode|decision episode",
);
add(
  Sparkles,
  "blue",
  "предложение|предложения|торговое предложение|утп компании|преимущество|ценностное обещание|ценность|микро предложение|утп|микроутп|микро утп|оффер|коммерческое предложение|ценностное предложение|кп|offer|offers|proposal|value proposition|usp",
);
add(
  Megaphone,
  "cyan",
  "кампания|кампании|объявление|креатив|рекламное объявление|реклама|маркетинг|продвижение|рекламная кампания|акция|акции|campaign|campaigns|advertising|marketing|promotion|ad campaign",
);
add(
  Funnel,
  "blue",
  "воронка|лид|лиды|конверсия|конверсии|лидогенерация|воронка продаж|продажа|продажи|сделка в работе|funnel|lead|leads|conversion|sale|sales|opportunity",
);
add(
  Radio,
  "slate",
  "канал|каналы|площадка|площадки|точка контакта|медиа|соцсеть|channel|channels|platform|media",
);
add(
  Newspaper,
  "blue",
  "контент|публикация|публикации|статья|статьи|новость|новости|пост|рекламный материал|content|publication|article|post|news",
);
add(
  Gauge,
  "cyan",
  "показатель|показатели|единица измерения|измерение|результат измерения|метрика|метрики|индекс|оценка|рейтинг|kpi|metric|metrics|indicator|score|rating",
);
add(
  MessagesSquare,
  "slate",
  "интервью|опрос|опросы|диалог|переписка|обсуждение|коммуникация|interview|discussion|conversation|poll",
);
add(
  MessageSquareText,
  "blue",
  "сообщение|сообщения|ответ|ответы|отзыв|отзывы|комментарий|комментарии|message|messages|answer|feedback|comment|review",
);
add(
  Mail,
  "cyan",
  "письмо|письма|почта|рассылка|рассылки|email|mail|newsletter",
);
add(
  Phone,
  "blue",
  "звонок|звонки|телефон|звонок клиенту|call|phone|phone call",
);

// Документы, процессы и знания
add(
  FileText,
  "slate",
  "договор|договоры|положение|положения|соглашения|документация|контракт|контракты|документ|документы|соглашение|акт|акты|регламент|инструкция|приказ|политика|доверенность|document|documents|contract|contracts|agreement|policy",
);
add(
  FileChartColumn,
  "blue",
  "отчет|отчеты|дашборд|отчетность|сводка|статистика|report|reports|statistics",
);
add(
  FileSpreadsheet,
  "cyan",
  "спецификация|спецификации|смета|таблица|таблицы|ведомость|таблица данных|specification|spreadsheet|table|tables",
);
add(
  NotebookText,
  "slate",
  "протокол|протоколы|заметка|заметки|журнал|протокол интервью|protocol|minutes|note|notes|log",
);
add(
  BookMarked,
  "blue",
  "источник|источники|источник информации|источник данных|литература|знание|знания|база знаний|публикация исследования|source|sources|reference|data source|knowledge base",
);
add(
  TextQuote,
  "cyan",
  "фрагмент|фрагменты|цитата|цитаты|выдержка|отрывок|фрагмент источника|quote|quotation|fragment|excerpt|snippet",
);
add(
  History,
  "slate",
  "версия|версии|ревизия|редакция|история|история изменений|версия карточки|изменение|изменения|версионируемая запись|version|versions|revision|history|change|versioned record",
);
add(
  FolderKanban,
  "blue",
  "проект|проекты|программа работ|инициатива|инициативы|project|projects|initiative",
);
add(
  ListTodo,
  "cyan",
  "задача|задачи|задание маркетологу|задание|задания|поручение|поручения|чек лист|task|tasks|assignment|checklist|action item",
);
add(
  Workflow,
  "blue",
  "процесс|процессы|бизнес процесс|сценарий использования|операция|операции|действие|действия|процедура|сценарий|сценарии|маршрут согласования|workflow|process|processes|operation|action|scenario",
);
add(
  Milestone,
  "slate",
  "этап|этапы|стадия|шаг|веха|статус|состояние|состояния|этапы процесса|stage|step|status|state|phase|milestone",
);
add(
  CalendarDays,
  "blue",
  "дата|даты|календарный план|событие|события|встреча|встречи|мероприятие|мероприятия|совещание|расписание|календарь|event|events|meeting|date|calendar|schedule",
);
add(
  Clock,
  "cyan",
  "время|срок|сроки|длительность|период|интервал|дедлайн|time|duration|deadline|period|interval",
);
add(
  SquareChartGantt,
  "blue",
  "план|планы|план действий|стратегия|медиаплан|график|дорожная карта|plan|strategy|roadmap|timeline",
);
add(
  ListChecks,
  "slate",
  "требование|требования|критерий приемки|техническое задание|тз|правило|правила|ограничение|ограничения|условие|условия|стандарт|норма|rule|rules|constraint|constraints|requirement|requirements|condition|standard",
);
add(
  FileCheck,
  "cyan",
  "согласование|утверждение|одобрение|сертификат|лицензия|approval|certificate|license",
);
add(
  TriangleAlert,
  "slate",
  "риск|риски|угроза|угрозы|инцидент|инциденты|предупреждение|нарушение|risk|risks|incident|threat|warning",
);
add(Bug, "blue", "ошибка|ошибки|дефект|сбой|баг|bug|error|defect|failure");
add(
  MapPin,
  "slate",
  "адрес|адреса|место|местоположение|локация|координаты|пункт|регион|город|страна|территория|address|location|region|city|country|place",
);
add(
  House,
  "cyan",
  "здание|помещение|офис|дом|сооружение|кабинет|building|room|office|house",
);
add(
  Route,
  "blue",
  "маршрут|путь|поездка|маршрут доставки|путь клиента|путь покупателя|route|journey|path|trip",
);
add(
  Car,
  "cyan",
  "автомобиль|транспорт|транспортное средство|машина|vehicle|car|transport",
);
add(
  HeartPulse,
  "blue",
  "пациент|здоровье|диагноз|лечение|медицинская услуга|health|patient|diagnosis|treatment",
);

// Информационные системы, техника и модели данных
add(
  Monitor,
  "blue",
  "компьютер|компьютеры|пк|рабочая станция|системный блок|монитор|экран|pc|computer|desktop|monitor|workstation",
);
add(Laptop, "slate", "ноутбук|ноутбуки|ультрабук|laptop|notebook");
add(
  Smartphone,
  "cyan",
  "смартфон|мобильное устройство|планшет|smartphone|tablet|mobile device",
);
add(Printer, "slate", "принтер|сканер|мфу|printer|scanner");
add(
  Cpu,
  "cyan",
  "оборудование|устройство|устройства|компонент|комплектующие|процессор|память|оперативная память|озу|видеокарта|плата|материнская плата|чип|cpu|gpu|ram|hardware|device|devices|component|processor|equipment",
);
add(
  HardDrive,
  "slate",
  "диск|накопитель|носитель|жесткий диск|схд|система хранения данных|ssd|hdd|disk|drive|storage",
);
add(
  Server,
  "blue",
  "сервер|серверы|дата центр|датацентр|цод|хост|кластер|виртуальная машина|server|servers|data center|datacenter|host|cluster|virtual machine",
);
add(
  Router,
  "cyan",
  "сеть|сети|роутер|маршрутизатор|коммутатор|сетевое оборудование|network|router|switch",
);
add(
  Database,
  "blue",
  "база данных|базы данных|бд|субд|набор данных|данные|реестр|коллекция|датасет|database|databases|db|dataset|data set|registry|collection|mongodb|postgresql|sql",
);
add(
  AppWindow,
  "slate",
  "приложение|приложения|программа|программы|система|системы|сервис|сервисы|информационная система|программное обеспечение|application|applications|software|system|app|crm|erp",
);
add(
  Plug,
  "blue",
  "интеграция|интеграции|коннектор|подключение|интерфейс|api|integration|connector|interface|endpoint",
);
add(
  CodeXml,
  "cyan",
  "код|алгоритм|скрипт|функция|формула|метод|модуль|исходный код|code|algorithm|script|function|formula|method|module",
);
add(
  Globe,
  "blue",
  "сайт|сайты|домен|портал|страница|посадочная страница|лендинг|веб сайт|ресурс|website|site|portal|domain|page|url",
);
add(
  ShieldCheck,
  "slate",
  "безопасность|защита|политика безопасности|контроль доступа|security|protection|access control|security policy",
);
add(
  Folder,
  "cyan",
  "папка|файлы|директория|архив|вложение|файл|folder|file|files|archive|attachment",
);
add(
  TableProperties,
  "slate",
  "карточка|карточки|карточка компании|карточка клиента|запись|записи|строка|профиль|анкета|карточка товара|record|records|row|card|profile|form",
);
add(
  Shapes,
  "blue",
  "класс|классы|тип|типы|модель|модели|шаблон|структура|тип данных|class|classes|type|model|template|structure",
);
add(
  Waypoints,
  "cyan",
  "онтология|онтологии|граф|схема|таксономия|модель данных|граф знаний|ontology|graph|schema|taxonomy|data model|knowledge graph",
);
add(
  Link2,
  "blue",
  "связь|связи|отношение|отношения|зависимость|ссылка|relationship|relation|link|dependency",
);
add(
  Settings,
  "slate",
  "параметр|параметры|свойство|свойства|атрибут|атрибуты|характеристика|характеристики|настройка|конфигурация|property|properties|attribute|parameter|configuration|setting",
);
add(
  Fingerprint,
  "cyan",
  "идентификатор|идентификаторы|идентичность|ключ|identifier|identity|uuid|iri",
);

add(
  Bot,
  "cyan",
  "агент|агенты|бот|помощник|ассистент|чат бот|ии агент|agent|agents|bot|assistant|chatbot",
);
add(
  BrainCircuit,
  "blue",
  "искусственный интеллект|нейросеть|ии|языковая модель|модель ии|нейронная сеть|машинное обучение|ai|llm|neural network|language model|machine learning",
);
add(
  Image,
  "slate",
  "изображение|изображения|фотография|фото|рисунок|иллюстрация|скриншот|image|images|photo|picture|screenshot",
);

const fallback: GlyphStyle = { Icon: Box, tone: "slate" };

function lookup(value: string) {
  const words = norm(
    value
      .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, "$1 $2")
      .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2"),
  ).match(/[\p{L}\p{N}]+/gu);
  if (!words) return;
  // Match the head of a compound first: «категория товара» vs ProductCategory.
  // At each position prefer a specific phrase over a single generic word.
  const russian = /\p{Script=Cyrillic}/u.test(value);
  for (let i = 0; i < words.length; i++) {
    for (let size = Math.min(longest, words.length - i); size > 0; size--) {
      const start = russian ? i : words.length - i - size;
      const match = labels.get(words.slice(start, start + size).join(" "));
      if (match) return match;
    }
  }
}

export function entityIcon(name: string, iri: string) {
  const byName = lookup(name);
  if (byName) return byName;
  const slug = local(iri.replace(/\/+$/, ""));
  return (slug === name ? undefined : lookup(slug)) ?? fallback;
}

// Every fact on the /resources pages must trace back to one of these links. All URLs
// were opened and checked on 27.09.2026 (see RESOURCES_UPDATED). Official sources first.

export type Source = { label: string; url: string; publisher: string; official?: boolean };

export const SOURCES = {
  calendar2026: {
    label: "НМТ-2026: календар проведення",
    url: "https://testportal.gov.ua/nmt-2026-kalendar-provedennya/",
    publisher: "УЦОЯО",
    official: true
  },
  basics2026: {
    label: "Основне про НМТ",
    url: "https://testportal.gov.ua/osnovne-pro-nmt-2026/",
    publisher: "УЦОЯО",
    official: true
  },
  components2026: {
    label: "Складники НМТ",
    url: "https://testportal.gov.ua/skladnyky-nmt-2026/",
    publisher: "УЦОЯО",
    official: true
  },
  format2026: {
    label: "НМТ-2026: яким буде тест",
    url: "https://testportal.gov.ua/nmt-2026-yakym-bude-test/",
    publisher: "УЦОЯО",
    official: true
  },
  howToRegister: {
    label: "НМТ-2026: як зареєструватися",
    url: "https://testportal.gov.ua/nmt-2026-yak-zareyestruvatysya/",
    publisher: "УЦОЯО",
    official: true
  },
  registrationDocs: {
    label: "НМТ-2026: що потрібно підготувати для реєстрації",
    url: "https://testportal.gov.ua/nmt-2026-shho-potribno-pidgotuvaty-dlya-reyestratsiyi/",
    publisher: "УЦОЯО",
    official: true
  },
  registrationProcedure: {
    label: "Процедура реєстрації",
    url: "https://testportal.gov.ua/protsedura-reyestratsiyi-2026/",
    publisher: "УЦОЯО",
    official: true
  },
  registrationService: {
    label: "Сервіс реєстрації для участі в НМТ",
    url: "https://my.testportal.gov.ua/registration/nmt",
    publisher: "УЦОЯО",
    official: true
  },
  rules: {
    label: "Правила проходження НМТ",
    url: "https://testportal.gov.ua/pravyla-prohodzhennya-nmt/",
    publisher: "УЦОЯО",
    official: true
  },
  sessionStart: {
    label: "НМТ-2026: старт основної сесії",
    url: "https://testportal.gov.ua/nmt-2026-start-osnovnoyi-sesiyi/",
    publisher: "УЦОЯО",
    official: true
  },
  results2026: {
    label: "НМТ-2026: деякі підсумки основних сесій",
    url: "https://testportal.gov.ua/nmt-2026-deyaki-pidsumky-osnovnyh-sesij/",
    publisher: "УЦОЯО",
    official: true
  },
  demo: {
    label: "Демонстраційні варіанти НМТ",
    url: "https://testportal.gov.ua/demonstratsijni-varianty-nmt/",
    publisher: "УЦОЯО",
    official: true
  },
  demo2026: {
    label: "Демонстраційні варіанти НМТ-2026",
    url: "https://testportal.gov.ua/demonstratsijnyj-variant-nmt-2026/",
    publisher: "УЦОЯО",
    official: true
  },
  prep: {
    label: "Підготовка до НМТ",
    url: "https://testportal.gov.ua/pidgotovka-do-nmt-2026/",
    publisher: "УЦОЯО",
    official: true
  },
  faqOfficial: {
    label: "Запитання-відповіді про НМТ",
    url: "https://testportal.gov.ua/zapytannya-vidpovidi-nmt-2026/",
    publisher: "УЦОЯО",
    official: true
  },
  edbo: {
    label: "Електронний кабінет вступника",
    url: "https://vstup.edbo.gov.ua/",
    publisher: "ЄДЕБО",
    official: true
  },
  edboCalculator: {
    label: "Калькулятор конкурсного бала",
    url: "https://vstup.edbo.gov.ua/konkurs-calculator",
    publisher: "ЄДЕБО",
    official: true
  },
  mon: {
    label: "Міністерство освіти і науки України",
    url: "https://mon.gov.ua/",
    publisher: "МОН",
    official: true
  },
  osvita2027: {
    label: "Коли відбувається реєстрація на НМТ-2027: важливі дати",
    url: "https://osvita.ua/test/registration/97652/",
    publisher: "Освіта.ua (12.08.2026)"
  },
  osvitaModel2027: {
    label: "Рада пішла на канікули, не визначивши модель НМТ-2027",
    url: "https://osvita.ua/test/98470/",
    publisher: "Освіта.ua (23.12.2026)"
  },
  tv24_2027: {
    label: "НМТ-2027: коли стане відомо, як і коли складатимемо тест",
    url: "https://24tv.ua/education/nmt-2027-koli-chekati-ofitsiynoyi-informatsiyi-shho-vidomo_n3135104",
    publisher: "24 Канал (04.09.2026)"
  },
  osvitaScores: {
    label: "НМТ-2026: як розрахувати бали національного мультитесту",
    url: "https://osvita.ua/test/ball/86433/",
    publisher: "Освіта.ua"
  },
  osvitaCabinet: {
    label: "Коли та як реєструють електронний кабінет вступника у 2026 році",
    url: "https://osvita.ua/consultations/bachelor/82700/",
    publisher: "Освіта.ua"
  },
  abitlyCalendar: {
    label: "Календар вступника 2026 (за наказом МОН № 373 від 26.02.2026)",
    url: "https://abitly.org/uk/novyny/vstup2026/kalendar-vstupnyka-2026",
    publisher: "Abitly"
  },
  abitlyScore: {
    label: "Конкурсний бал 2026: формула, приклади розрахунку",
    url: "https://abitly.org/uk/novyny/vstup2026/yak-rakhuyetsya-konkursnyi-bal-2026",
    publisher: "Abitly"
  },
  retakes: {
    label: "Скільки разів можна перескладати НМТ?",
    url: "https://www.education.ua/vstup/faq/193/",
    publisher: "Education.ua"
  },
  feeRbc: {
    label: "В УЦОЯО не планують вводити плату, якщо учасник не з’явився на тестування",
    url: "https://www.rbc.ua/rus/news/chi-dovedetsya-platiti-neyavku-nmt-utsoyao-1779185992.html",
    publisher: "РБК-Україна (19.05.2026)"
  },
  totEntry: {
    label: "Вступ без НМТ і без паспорта: для абітурієнтів із ТОТ діятимуть спрощені умови у 2026 році",
    url: "https://nus.org.ua/2026/04/21/vstup-bez-nmt-i-bez-pasporta-dlya-abituriyentiv-iz-tot-diyatymut-sproshheni-umovy-u-2026-rotsi/",
    publisher: "Нова українська школа"
  },
  unicefHotlines: {
    label: "Гарячі лінії психологічної допомоги та протидії насиллю",
    url: "https://www.unicef.org/ukraine/stories/hot-lines",
    publisher: "ЮНІСЕФ Україна"
  },
  lifeline: {
    label: "Lifeline Ukraine — лінія 7333",
    url: "https://lifelineukraine.com/",
    publisher: "Lifeline Ukraine"
  },
  youtube: {
    label: "YouTube-канал УЦОЯО",
    url: "https://www.youtube.com/@UCEQA",
    publisher: "УЦОЯО",
    official: true
  }
} satisfies Record<string, Source>;

export type SourceKey = keyof typeof SOURCES;

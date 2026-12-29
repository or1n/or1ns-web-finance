// Every page string in English and Dutch (tests/i18n.test.mjs keeps both complete).
export const STRINGS = {
  en: {
    ps: {"title":"Import payslips","sub":"PDF payslips and salary specifications (Salarisspecificatie). They are read on this PC.","importButton":"Import documents","inboxHint":"Reads the PDF files in the inbox folder of the app's data folder and the folders of saved documents, and recognises each by its terms. You see a preview before anything is stored.","chooseFiles":"Or choose PDF files","reading":"Reading file {n} of {total}...","checking":"Reading the payslips...","tooBig":"Together the files are larger than 16 MB. Choose fewer.","inboxEmpty":"No PDF files found.","file":"File","result":"Result","employer":"Employer","month":"Month","status":{"new":"New","duplicate":"Already there"},"sameMonth":"Another payslip for this month","unmatched":"Lines differ from the payout by {amount}: check","doImport":"Import {n} new payslips","imported":"Imported {added}, already there {skipped}, not readable {failed}","yearsTitle":"Totals per year","addByHand":"Add a payment by hand","noStatement":"No annual total needed","yearsSub":"Taxable wage and wage tax withheld per employer, for the income tax return.","yearsNote":"The sums add up the stored payslips. The printed columns are the running totals on the last payslip of the year. Always compare with the annual statement (jaaropgave) of the employer.","year":"Year","months":"Months","printedTaxable":"Printed taxable wage","printedTax":"Printed wage tax","differs":"Differs","listTitle":"Stored payslips","listSub":"Correct a figure or what a line is.","none":"No payslips stored yet.","edited":"Corrected","correct":"Correct","deleteTitle":"Delete this payslip?","deleteText":"Its figures are removed. The PDF file is not touched.","f":{"gross":"Gross pay","taxable":"Taxable wage","taxWithheld":"Wage tax withheld","net":"Net paid","ikb":"IKB paid","holidayPay":"Holiday pay","pension":"Pension premium","reimbursed":"Reimbursements","travel":"Travel reimbursement"},"type":{"income":"Income","reimbursement":"Reimbursement","deduction":"Deduction","tax":"Tax","info":"Information"}},
    fu: {"title":"Travel pay against fuel","sub":"How much of the fuel you paid the travel reimbursement on your payslips covers, per month.","total":"Months with a payslip: {reimbursed} reimbursed, {fuel} spent on fuel, {share} covered.","spent":"Fuel paid","covered":"Covered","difference":"Difference","payments":"Payments","noSlip":"No payslip","noPayments":"No payments to show. Search to find others.","isFuel":"Fuel","none":"Import payslips and your bank export first."},
    title: "Finance", tagline: "Your bank export, explained, on this PC only", profile: "Profile", newProfile: "New profile", addProfile: "+ Profile",
    profileText: "A profile has its own transactions.", name: "Name", cancel: "Cancel", demoNote: "This is the made-up example profile. Start your own to import your export.",
    startOwn: "Start my own", tabs: { letters: "Letters", payslips: "Payslips", fuel: "Fuel", overview: "Overview", transactions: "Transactions", paybacks: "Paybacks", review: "Review", recurring: "Recurring", import: "Import" },
    loading: "Loading...", couldNotLoad: "Could not load", saved: "Saved",
    empty: "No transactions yet. Open Import and choose your Rabobank CSV file.", noMatch: "No transactions match these filters.",
    filters: "Filters", period: "Period",
    from: "From", to: "To", account: "Account", category: "Category", allCategories: "All categories", kind: "Type",
    search: "Search", searchHint: "Name or description", min: "Amount from", max: "Amount to", clear: "Clear filters",
    income: "Income", spending: "Spending", net: "Net", moved: "Between own accounts", refundsIncluded: "Refunds of {amount} already subtracted",
    byCategory: "Spending per category", byCategorySub: "Where the money went; choose a row to see its transactions.", byMonth: "Per month", byMonthSub: "Income and spending per month.",
    byMerchant: "Top merchants", byMerchantSub: "The 25 you spent most at.", incomeFrom: "Income per source", nothingHere: "Nothing in this period.",
    merchant: "Merchant", amount: "Amount", date: "Date", description: "Description", times: "Times", total: "Total",
    count: { one: "{n} transaction", other: "{n} transactions" }, pageOf: "Page {page} of {pages}", previous: "Previous", next: "Next", exportCsv: "Export CSV", why: "Why this category",
    remember: "Remember this merchant", rememberHint: "applies to all its transactions, also future imports", applied: { one: "{n} transaction updated", other: "{n} transactions updated" },
    close: "Close", bankCode: "Bank code", counterAccount: "Counter account", interestDate: "Value date", balanceAfter: "Balance afterwards", sequence: "Sequence number",
    mandate: "Mandate", creditorId: "Creditor ID", paymentRef: "Payment reference", txRef: "Transaction reference", original: "Original amount", returnReason: "Reason for return", otherParty: "Other party",
    reviewTitle: "Review queue", reviewSub: "Categories the rules could only guess. Your choice is remembered for the merchant.", reviewDone: "Nothing left to review.",
    reviewLeft: { one: "{n} merchant left", other: "{n} merchants left" }, choose: "Choose a category",
    recurringTitle: "Recurring payments", recurringSub: "Subscriptions and fixed costs found from the dates and amounts.", recurringNone: "No repeating payments found yet. A few months of data are needed.",
    perYear: "Per year", rhythm: "How often", lastPaid: "Last", expected: "Expected next", stopped: "Seems stopped", yearlyTotal: "Active fixed costs: {amount} a year",
    cad: { weekly: "Weekly", fourWeekly: "Every 4 weeks", monthly: "Monthly", quarterly: "Quarterly", halfYearly: "Every 6 months", yearly: "Yearly" },
    importTitle: "Import a Rabobank export", importSub: "Download a CSV in Rabo internet banking and choose it here. The file stays on this PC.",
    chooseFile: "CSV file", dropHint: "or drop the file here", reading: "Reading the file...", checking: "Checking {name}...", importing: "Importing...", tooBig: "The file is larger than 16 MB. Export a shorter period.",
    preview: "Preview", previewSummary: "{total} rows from {from} to {to}: {fresh} new, {duplicates} already there, {conflicts} conflicting. File encoding {encoding}.",
    conflictNote: "Conflicting rows have the number of a stored row but another date or amount. They are not imported and nothing is overwritten.",
    badRows: "Rows that could not be read (line numbers): {lines}", mapping: "Column check", field: "Field", column: "Column in your file", missingColumn: "not in the file",
    extraColumns: "Columns that are not used: {list}", codesInFile: "Transaction codes in this file", firstRows: "First rows", doImport: { one: "Import {n} new row", other: "Import {n} new rows" }, nothingNew: "Nothing new to import.",
    imported: "Imported {added}, skipped {skipped}", importHistory: "Imports", undo: "Undo", undoTitle: "Remove this import?", undoText: "The {n} rows it added are deleted. The CSV file is not touched.", remove: "Remove",
    removed: { one: "{n} row removed", other: "{n} rows removed" }, added: "Added", skipped: "Skipped", when: "When",
    accounts: "Accounts", accountName: "Your name for it", save: "Save", rows: "Rows", balance: "Last balance",
    memory: "Remembered merchants", forget: "Forget", memoryNone: "Nothing remembered yet.",
    errors: { payslipFiles: "Choose 1 to 80 PDF files.", payslipTooBig: "The file is larger than 4 MB.", payslipUnknown: "Not a document layout that can be read.", payslipLayout: "The payslip was recognised but its figures could not be read.", payslipNoText: "The PDF holds no text (a scan?).", notPdf: "This is not a PDF file.", pdfEncrypted: "The PDF is protected with a password.", pdfDamaged: "The PDF is damaged.", pdfTooBig: "The PDF is too large to read.", badValue: "Give amounts as 1234,56 and a valid month.", notRabo: "This is not a Rabobank CSV export.", empty: "The file is empty.", quote: "The file is damaged: a quoted cell is never closed.", tooMany: "The file has too many rows.", demo: "The example profile takes no imports. Switch to your own profile first." },
    kinds: { expense: "Expense", refund: "Refund", income: "Income", transfer: "Transfer" },
    cat: {
      salary: "Salary", interest: "Interest", otherIncome: "Other income", groceries: "Groceries", eatingOut: "Eating out",
      transport: "Public transport and taxi", car: "Car and parking", fuel: "Fuel", games: "Games", hobbies: "Hobbies", onlineMarket: "AliExpress (gadgets, cables, clothes, presents)", electronics: "Electronics and phones", clothing: "Clothing", investments: "Investments", housing: "Rent and mortgage", utilities: "Energy and water", telecom: "Phone and internet",
      insurance: "Insurance", health: "Health", personalCare: "Personal care", shopping: "Shopping", home: "House and garden", entertainment: "Leisure",
      subscriptions: "Subscriptions", sport: "Sport", travel: "Travel", education: "Education", children: "Children", pets: "Pets", taxes: "Taxes",
      gifts: "Gifts and charity", cash: "Cash", fees: "Bank costs", debt: "Pay later and debts", otherSpending: "Other spending", uncategorised: "Not categorised",
      transfer: "Own accounts", savings: "Savings",
    },
    code: {
      ac: "Acceptgiro (payment slip)", ba: "Card payment at a terminal", bc: "Contactless card payment", bg: "Bank transfer you ordered", bv: "Payment request", cb: "Payment received from a creditor run",
      db: "Various bookings (also bank costs)", eb: "Business direct debit", ei: "Euro direct debit", fb: "Digital invoice", ga: "Cash machine, euros", gb: "Cash machine, other currency",
      id: "iDEAL payment", kh: "Counter transaction", ma: "Direct debit", sb: "Salary payment", sp: "Urgent payment", tb: "Transfer between own accounts", wb: "Foreign payment",
      ec: "Online card payment (probably)", we: "iDEAL | Wero payment (probably)", wr: "iDEAL | Wero payment (probably)",
      unknown: "Not in Rabobank's published list of letter codes",
    },
    rule: {
      ownAccount: "The counter account is one of your own imported accounts.", remembered: "You chose this for {detail}.", manual: "You set this one by hand.",
      codeTransfer: "Bank code {detail}: a transfer between your own accounts.", codeCash: "Bank code {detail}: cash taken out.", codeSalary: "Bank code {detail}: a salary payment.",
      wordSalary: "Incoming with the word {detail}.", wordBenefit: "Incoming with the word {detail}.", wordInterest: "Incoming with the word {detail}.", bankCosts: "A booking without counter party that names costs.",
      merchantWord: "The name or description contains {detail}.", refundMerchant: "Money back from {detail}: it reduces spending.", refundWord: "Money back ({detail}): it reduces spending.",
      refundSeen: "You also paid {detail}, so this counts as money back.", incoming: "Money in, source not recognised.", noRule: "No rule recognises this name.",
    },
  },
  nl: {
    ps: {"title":"Loonstroken importeren","sub":"PDF-loonstroken en salarisspecificaties. Ze worden op deze pc gelezen.","importButton":"Documenten importeren","inboxHint":"Leest de PDF-bestanden in de map inbox van de app en de mappen met opgeslagen documenten, en herkent elk aan de termen. Je ziet eerst een voorbeeld voordat er iets wordt opgeslagen.","chooseFiles":"Of kies PDF-bestanden","reading":"Bestand {n} van {total} lezen...","checking":"Loonstroken lezen...","tooBig":"Samen zijn de bestanden groter dan 16 MB. Kies er minder.","inboxEmpty":"Geen PDF-bestanden gevonden.","file":"Bestand","result":"Resultaat","employer":"Werkgever","month":"Maand","status":{"new":"Nieuw","duplicate":"Staat er al"},"sameMonth":"Nog een loonstrook voor deze maand","unmatched":"Regels wijken {amount} af van de uitbetaling: controleer","doImport":"{n} nieuwe loonstroken importeren","imported":"{added} geïmporteerd, {skipped} stonden er al, {failed} niet leesbaar","yearsTitle":"Totalen per jaar","addByHand":"Betaling met de hand toevoegen","noStatement":"Geen jaartotaal nodig","yearsSub":"Loon voor de loonheffing en ingehouden loonheffing per werkgever, voor de aangifte inkomstenbelasting.","yearsNote":"De sommen tellen de opgeslagen loonstroken op. De kolommen 'op de strook' zijn de cumulatieven op de laatste loonstrook van het jaar. Vergelijk altijd met de jaaropgave van de werkgever.","year":"Jaar","months":"Maanden","printedTaxable":"Loon op de strook","printedTax":"Heffing op de strook","differs":"Wijkt af","listTitle":"Opgeslagen loonstroken","listSub":"Corrigeer een bedrag of de soort van een regel.","none":"Nog geen loonstroken opgeslagen.","edited":"Gecorrigeerd","correct":"Corrigeren","deleteTitle":"Deze loonstrook verwijderen?","deleteText":"De bedragen worden verwijderd. Het PDF-bestand blijft staan.","f":{"gross":"Brutoloon","taxable":"Loon voor de loonheffing","taxWithheld":"Ingehouden loonheffing","net":"Netto uitbetaald","ikb":"IKB uitbetaald","holidayPay":"Vakantiegeld","pension":"Pensioenpremie","reimbursed":"Vergoedingen","travel":"Reiskostenvergoeding"},"type":{"income":"Inkomen","reimbursement":"Vergoeding","deduction":"Inhouding","tax":"Belasting","info":"Informatie"}},
    fu: {"title":"Reiskosten tegenover brandstof","sub":"Welk deel van je betaalde brandstof de reiskostenvergoeding op je loonstroken dekt, per maand.","total":"Maanden met een loonstrook: {reimbursed} vergoed, {fuel} aan brandstof uitgegeven, {share} gedekt.","spent":"Brandstof betaald","covered":"Gedekt","difference":"Verschil","payments":"Betalingen","noSlip":"Geen loonstrook","noPayments":"Geen betalingen om te tonen. Zoek om andere te vinden.","isFuel":"Brandstof","none":"Importeer eerst loonstroken en je bankexport."},
    title: "Financiën", tagline: "Je bankexport uitgelegd, alleen op deze pc", profile: "Profiel", newProfile: "Nieuw profiel", addProfile: "+ Profiel",
    profileText: "Elk profiel heeft zijn eigen transacties.", name: "Naam", cancel: "Annuleren", demoNote: "Dit is het verzonnen voorbeeldprofiel. Begin je eigen profiel om je export in te lezen.",
    startOwn: "Mijn eigen starten", tabs: { payslips: "Loonstroken", fuel: "Brandstof", overview: "Overzicht", transactions: "Transacties", paybacks: "Terugbetalingen", review: "Controleren", recurring: "Terugkerend", import: "Importeren" },
    loading: "Laden...", couldNotLoad: "Laden mislukt", saved: "Opgeslagen",
    empty: "Nog geen transacties. Open Importeren en kies je CSV-bestand van de Rabobank.", noMatch: "Geen transacties bij deze filters.",
    filters: "Filters", period: "Periode",
    from: "Van", to: "Tot en met", account: "Rekening", category: "Categorie", allCategories: "Alle categorieën", kind: "Soort",
    search: "Zoeken", searchHint: "Naam of omschrijving", min: "Bedrag vanaf", max: "Bedrag tot", clear: "Filters wissen",
    income: "Inkomsten", spending: "Uitgaven", net: "Saldo", moved: "Tussen eigen rekeningen", refundsIncluded: "{amount} aan terugbetalingen is al afgetrokken",
    byCategory: "Uitgaven per categorie", byCategorySub: "Waar het geld heen ging; kies een regel voor de transacties.", byMonth: "Per maand", byMonthSub: "Inkomsten en uitgaven per maand.",
    byMerchant: "Grootste winkels", byMerchantSub: "De 25 waar je het meest uitgaf.", incomeFrom: "Inkomsten per bron", nothingHere: "Niets in deze periode.",
    merchant: "Winkel", amount: "Bedrag", date: "Datum", description: "Omschrijving", times: "Keer", total: "Totaal",
    count: { one: "{n} transactie", other: "{n} transacties" }, pageOf: "Pagina {page} van {pages}", previous: "Vorige", next: "Volgende", exportCsv: "CSV exporteren", why: "Waarom deze categorie",
    remember: "Deze winkel onthouden", rememberHint: "geldt voor al zijn transacties, ook bij volgende imports", applied: { one: "{n} transactie bijgewerkt", other: "{n} transacties bijgewerkt" },
    close: "Sluiten", bankCode: "Bankcode", counterAccount: "Tegenrekening", interestDate: "Rentedatum", balanceAfter: "Saldo erna", sequence: "Volgnummer",
    mandate: "Machtiging", creditorId: "Incassant-ID", paymentRef: "Betalingskenmerk", txRef: "Transactiereferentie", original: "Oorspronkelijk bedrag", returnReason: "Reden van retour", otherParty: "Andere partij",
    reviewTitle: "Te controleren", reviewSub: "Categorieën die de regels alleen konden gokken. Je keuze wordt onthouden voor de winkel.", reviewDone: "Niets meer te controleren.",
    reviewLeft: { one: "Nog {n} winkel", other: "Nog {n} winkels" }, choose: "Kies een categorie",
    recurringTitle: "Terugkerende betalingen", recurringSub: "Abonnementen en vaste lasten, gevonden aan de datums en bedragen.", recurringNone: "Nog geen terugkerende betalingen gevonden. Daarvoor zijn een paar maanden nodig.",
    perYear: "Per jaar", rhythm: "Hoe vaak", lastPaid: "Laatste", expected: "Volgende verwacht", stopped: "Lijkt gestopt", yearlyTotal: "Lopende vaste lasten: {amount} per jaar",
    cad: { weekly: "Wekelijks", fourWeekly: "Elke 4 weken", monthly: "Maandelijks", quarterly: "Per kwartaal", halfYearly: "Halfjaarlijks", yearly: "Jaarlijks" },
    importTitle: "Rabobank-export importeren", importSub: "Download een CSV in Rabo internetbankieren en kies die hier. Het bestand blijft op deze pc.",
    chooseFile: "CSV-bestand", dropHint: "of sleep het bestand hierheen", reading: "Bestand lezen...", checking: "{name} controleren...", importing: "Importeren...", tooBig: "Het bestand is groter dan 16 MB. Exporteer een kortere periode.",
    preview: "Voorbeeld", previewSummary: "{total} regels van {from} tot en met {to}: {fresh} nieuw, {duplicates} al aanwezig, {conflicts} in conflict. Codering van het bestand {encoding}.",
    conflictNote: "Regels in conflict hebben het nummer van een opgeslagen regel maar een andere datum of een ander bedrag. Ze worden niet ingelezen en niets wordt overschreven.",
    badRows: "Niet leesbare regels (regelnummers): {lines}", mapping: "Controle van de kolommen", field: "Veld", column: "Kolom in je bestand", missingColumn: "niet in het bestand",
    extraColumns: "Kolommen die niet worden gebruikt: {list}", codesInFile: "Transactiecodes in dit bestand", firstRows: "Eerste regels", doImport: { one: "{n} nieuwe regel importeren", other: "{n} nieuwe regels importeren" }, nothingNew: "Niets nieuws om te importeren.",
    imported: "{added} ingelezen, {skipped} overgeslagen", importHistory: "Imports", undo: "Terugdraaien", undoTitle: "Deze import verwijderen?", undoText: "De {n} toegevoegde regels worden verwijderd. Het CSV-bestand blijft staan.", remove: "Verwijderen",
    removed: { one: "{n} regel verwijderd", other: "{n} regels verwijderd" }, added: "Toegevoegd", skipped: "Overgeslagen", when: "Wanneer",
    accounts: "Rekeningen", accountName: "Je eigen naam ervoor", save: "Opslaan", rows: "Regels", balance: "Laatste saldo",
    memory: "Onthouden winkels", forget: "Vergeten", memoryNone: "Nog niets onthouden.",
    errors: { payslipFiles: "Kies 1 tot 80 PDF-bestanden.", payslipTooBig: "Het bestand is groter dan 4 MB.", payslipUnknown: "Deze documentindeling kan niet worden gelezen.", payslipLayout: "De loonstrook is herkend, maar de bedragen konden niet worden gelezen.", payslipNoText: "De PDF bevat geen tekst (een scan?).", notPdf: "Dit is geen PDF-bestand.", pdfEncrypted: "De PDF is met een wachtwoord beveiligd.", pdfDamaged: "De PDF is beschadigd.", pdfTooBig: "De PDF is te groot om te lezen.", badValue: "Vul bedragen in als 1234,56 en een geldige maand.", notRabo: "Dit is geen CSV-export van de Rabobank.", empty: "Het bestand is leeg.", quote: "Het bestand is beschadigd: een aanhalingsteken wordt niet gesloten.", tooMany: "Het bestand heeft te veel regels.", demo: "In het voorbeeldprofiel kun je niet importeren. Ga eerst naar je eigen profiel." },
    kinds: { expense: "Uitgave", refund: "Terugbetaling", income: "Inkomst", transfer: "Overboeking" },
    cat: {
      salary: "Salaris", interest: "Rente", otherIncome: "Overige inkomsten", groceries: "Boodschappen", eatingOut: "Uit eten",
      transport: "Openbaar vervoer en taxi", car: "Auto en parkeren", fuel: "Brandstof", games: "Games", hobbies: "Hobby's", onlineMarket: "AliExpress (gadgets, kabels, kleding, cadeaus)", electronics: "Elektronica en telefoons", clothing: "Kleding", investments: "Beleggen", housing: "Huur en hypotheek", utilities: "Energie en water", telecom: "Telefoon en internet",
      insurance: "Verzekeringen", health: "Zorg", personalCare: "Persoonlijke verzorging", shopping: "Winkelen", home: "Huis en tuin", entertainment: "Vrije tijd",
      subscriptions: "Abonnementen", sport: "Sport", travel: "Reizen", education: "Onderwijs", children: "Kinderen", pets: "Huisdieren", taxes: "Belastingen",
      gifts: "Cadeaus en goede doelen", cash: "Contant geld", fees: "Bankkosten", debt: "Achteraf betalen en schulden", otherSpending: "Overige uitgaven", uncategorised: "Niet ingedeeld",
      transfer: "Eigen rekeningen", savings: "Sparen",
    },
    code: {
      ac: "Acceptgiro", ba: "Pinbetaling aan de betaalautomaat", bc: "Contactloos betaald", bg: "Overschrijving die je zelf deed", bv: "Betaalverzoek", cb: "Crediteurenbetaling ontvangen",
      db: "Diverse boekingen (ook bankkosten)", eb: "Zakelijke incasso", ei: "Euro-incasso", fb: "Digitale nota", ga: "Geldautomaat, euro", gb: "Geldautomaat, vreemde valuta",
      id: "iDEAL-betaling", kh: "Transactie aan de balie", ma: "Machtiging", sb: "Salarisbetaling", sp: "Spoedbetaling", tb: "Overboeking tussen eigen rekeningen", wb: "Buitenlandse betaling",
      ec: "Online kaartbetaling (waarschijnlijk)", we: "iDEAL | Wero-betaling (waarschijnlijk)", wr: "iDEAL | Wero-betaling (waarschijnlijk)",
      unknown: "Staat niet in de gepubliceerde lettercodes van de Rabobank",
    },
    rule: {
      ownAccount: "De tegenrekening is een van je eigen ingelezen rekeningen.", remembered: "Je koos dit voor {detail}.", manual: "Deze heb je zelf ingesteld.",
      codeTransfer: "Bankcode {detail}: een overboeking tussen eigen rekeningen.", codeCash: "Bankcode {detail}: contant geld opgenomen.", codeSalary: "Bankcode {detail}: een salarisbetaling.",
      wordSalary: "Bijschrijving met het woord {detail}.", wordBenefit: "Bijschrijving met het woord {detail}.", wordInterest: "Bijschrijving met het woord {detail}.", bankCosts: "Een boeking zonder tegenpartij die kosten noemt.",
      merchantWord: "De naam of omschrijving bevat {detail}.", refundMerchant: "Geld terug van {detail}: het verlaagt de uitgaven.", refundWord: "Geld terug ({detail}): het verlaagt de uitgaven.",
      refundSeen: "Je betaalde ook aan {detail}, dus dit telt als geld terug.", incoming: "Geld binnen, bron niet herkend.", noRule: "Geen regel herkent deze naam.",
    },
  },
};

// fixed costs and PDF reports
Object.assign(STRINGS.en, {
  fixedTitle: "Fixed costs and subscriptions",
  avgMonth: "Per month", contracts: "Contracts", perCategory: "Per category", perCategorySub: "What each kind of fixed cost came to in the chosen period, in total, per month on average and per month or year.",
  priceChanges: "Price changes", priceChangesSub: "A new amount that stayed, for payments that repeat.",
  was: "Was", became: "Became", difference: "Difference", vsPrevious: "Spending vs month before",
  reportFooter: "Made from your own bank export on this PC. Categories are set by rules and your corrections.",
});
Object.assign(STRINGS.nl, {
  fixedTitle: "Vaste lasten en abonnementen",
  avgMonth: "Per maand", contracts: "Contracten", perCategory: "Per categorie", perCategorySub: "Wat elk soort vaste last in de gekozen periode kostte: totaal, gemiddeld per maand en per maand of jaar.",
  priceChanges: "Prijswijzigingen", priceChangesSub: "Een nieuw bedrag dat bleef, bij terugkerende betalingen.",
  was: "Was", became: "Werd", difference: "Verschil", vsPrevious: "Uitgaven t.o.v. vorige maand",
  reportFooter: "Gemaakt uit je eigen bankexport op deze pc. Categorieën komen uit regels en je eigen correcties.",
});
STRINGS.en.tabs.fixed = "Fixed costs";
STRINGS.nl.tabs.fixed = "Vaste lasten";

// periods, grouped categories, subscriptions and own accounts
Object.assign(STRINGS.en, {
  all: "All", modes: { month: "Month", quarter: "Quarter", year: "Year", last3: "Last 3 months", last12: "Last 12 months", range: "Between dates", all: "All" },
  group: { income: "Income", living: "Home and bills", daily: "Daily life", moving: "Transport and travel", leisure: "Leisure and learning", things: "Shopping and gifts", money: "Money", other: "Other" },
  allOf: "All of {group}", findCategory: "Search a category", nothingFound: "No category found", subscription: "Subscription", subscriptionsOnly: "Subscriptions only", yes: "Yes",
  mine: "Counter account is mine", notMine: "Counter account is not mine", mineHint: "Money to and from your own account is not income or spending",
  movedNote: "Not counted as income or spending", paidInPeriod: "Paid in period", periodSummary: "{total} in this period, on average {month} a month",
  reportPdf: "Report (PDF)", report: "Report", overTime: "Over time", contractsSub: "Every fixed cost and subscription, with what was paid per month or year.",
});
Object.assign(STRINGS.nl, {
  all: "Alles", modes: { month: "Maand", quarter: "Kwartaal", year: "Jaar", last3: "Laatste 3 maanden", last12: "Laatste 12 maanden", range: "Tussen datums", all: "Alles" },
  group: { income: "Inkomsten", living: "Wonen en vaste lasten", daily: "Dagelijks leven", moving: "Vervoer en reizen", leisure: "Vrije tijd en leren", things: "Winkelen en cadeaus", money: "Geld", other: "Overig" },
  allOf: "Alles van {group}", findCategory: "Zoek een categorie", nothingFound: "Geen categorie gevonden", subscription: "Abonnement", subscriptionsOnly: "Alleen abonnementen", yes: "Ja",
  mine: "Tegenrekening is van mij", notMine: "Tegenrekening is niet van mij", mineHint: "Geld van en naar je eigen rekening telt niet als inkomst of uitgave",
  movedNote: "Telt niet als inkomst of uitgave", paidInPeriod: "Betaald in periode", periodSummary: "{total} in deze periode, gemiddeld {month} per maand",
  reportPdf: "Rapport (PDF)", report: "Rapport", overTime: "Door de tijd", contractsSub: "Elke vaste last en elk abonnement, met wat per maand of jaar is betaald.",
});
STRINGS.en.cat.government = "Government support (allowances, subsidies, refunds)";
STRINGS.nl.cat.government = "Overheid (toeslagen, subsidies, teruggaven)";
STRINGS.en.cat.benefits = "Benefits, pension and study grant";
STRINGS.nl.cat.benefits = "Uitkeringen, pensioen en studiefinanciering";
STRINGS.en.rule.lookup = "Looked up by business name: {detail}.";
STRINGS.nl.rule.lookup = "Opgezocht op bedrijfsnaam: {detail}.";
STRINGS.en.rule.wordGovernment = "Money from the government ({detail}).";
STRINGS.nl.rule.wordGovernment = "Geld van de overheid ({detail}).";
Object.assign(STRINGS.en, {
  pb: {
    view: { suggestions: "Suggestions", employer: "Employer", owed: "Still owed to me", rules: "Shared costs, rules and links" },
    suggestTitle: "Suggested paybacks", suggestSub: "Money received that looks like it pays back something you paid. You decide.",
    suggestCount: "{n} with a suggestion ({high} very likely), {open} payments received not yet linked", matchNow: "Apply my rules now", nothingSure: "Nothing new to link by rule",
    noSuggestions: "No suggestions right now.", link: "Link", notThis: "Not this one", notPayback: "Not a payback", sure: "{n}% sure", unlink: "Unlink", open: "Open",
    over: "That is more than is left to allocate.", needPeople: "Add at least one person with an amount.", autoLinked: { one: "{n} payback linked by your rules", other: "{n} paybacks linked by your rules" },
    reason: { rule: "Your group rule", exact: "Same amount", split: "Equal share", words: "Same words", topic: "Words fit the category", sameWeek: "Same week", recent: "Recent", social: "Often shared", request: "Payment request", learnedMerchant: "Paid this back before", learnedCategory: "Paid this kind back before" },
    source: { manual: "By hand", suggest: "Suggestion", rule: "Group rule", share: "Shared cost" },
    paidBackTitle: "Paid back to you", paysBackTitle: "What this pays back", netLine: "Paid {gross}, {back} came back: it cost you {net}", netShort: "net {net}", isPayback: "payback", partPayback: "{amount} payback",
    paidBackTotal: "Paid back {amount}", paidBackLabel: "Paid back to you", paidBackNote: "Spending before paybacks: {gross}",
    candidatesIn: "Money received that could belong here", candidatesOut: "Payments this could pay back", open_amount: "Still open {amount}", noCandidates: "Nothing fits. Search by name or description.",
    expectBack: "Expected back", splitBetween: "Split equally between", peopleCount: { one: "{n} person", other: "{n} people, including me" },
    makeShared: "Share this recurring cost", sharedTitle: "Shared recurring costs", sharedHow: "Name who pays a share each time. Their payments are linked by themselves and you see who has paid.",
    people: "People", person: "Name", share: "Their share", matchWords: "Found by", matchHint: "Name or account on their payments", addPerson: "Add a person", sharedSub: "{merchant}, since {date}",
    makeGroup: "Make this a repeating group buy", groupTitle: "Repeating group buys", groupHow: "Payments received after such a purchase belong to the latest one on or before their date.",
    days: "Within days", maxEach: "At most per person", words: "Only with these words", wordsHint: "Optional, separated by commas", onlyDay: "Only purchases on a {day}", autoLink: "Link by itself, without asking",
    when: "When", linking: "Linking", auto: "By itself", asks: "Asks first", anyDay: "Any day", withinDays: "within {n} days", atMost: "at most {amount}", noRules: "None yet. Open a payment in Transactions to add one.",
    linksTitle: "Linked paybacks", noLinks: "Nothing linked yet.", from: "Received from", how: "How",
    owedTotal: "Still owed: {amount}", paid: "Paid {amount}", ofPaid: "{paid} of {total}", oneOffTitle: "One-off advances", oneOffSub: "Payments where you said what you expect back.",
    expected: "Expected", received: "Received", stillOwed: "Still owed", noExpected: "Nothing is expected back right now.", noShares: "No shared recurring costs yet.",
  },
  fx: {
    whatFor: "What it is for", addNote: "Add a description", status: "Fixed cost?", group: "Group", perMonth: "Per month", hidden: "Not fixed costs ({n})", restore: "Count it again",
    state: { found: "As found", yes: "Fixed cost", cancelled: "Cancelled", no: "Not a fixed cost" },
  },
});
Object.assign(STRINGS.nl, {
  pb: {
    view: { suggestions: "Voorstellen", employer: "Werkgever", owed: "Nog te ontvangen", rules: "Gedeelde kosten, regels en koppelingen" },
    suggestTitle: "Voorgestelde terugbetalingen", suggestSub: "Ontvangen geld dat iets lijkt terug te betalen dat jij betaalde. Jij beslist.",
    suggestCount: "{n} met een voorstel ({high} zeer waarschijnlijk), {open} ontvangen betalingen nog niet gekoppeld", matchNow: "Mijn regels nu toepassen", nothingSure: "Niets nieuws te koppelen volgens de regels",
    noSuggestions: "Nu geen voorstellen.", link: "Koppelen", notThis: "Deze niet", notPayback: "Geen terugbetaling", sure: "{n}% zeker", unlink: "Ontkoppelen", open: "Openen",
    over: "Dat is meer dan er nog te verdelen is.", needPeople: "Voeg minstens één persoon met een bedrag toe.", autoLinked: { one: "{n} terugbetaling gekoppeld volgens je regels", other: "{n} terugbetalingen gekoppeld volgens je regels" },
    reason: { rule: "Jouw groepsregel", exact: "Zelfde bedrag", split: "Gelijk deel", words: "Zelfde woorden", topic: "Woorden passen bij de categorie", sameWeek: "Zelfde week", recent: "Recent", social: "Vaak gedeeld", request: "Betaalverzoek", learnedMerchant: "Betaalde dit eerder terug", learnedCategory: "Betaalde zoiets eerder terug" },
    source: { manual: "Met de hand", suggest: "Voorstel", rule: "Groepsregel", share: "Gedeelde kosten" },
    paidBackTitle: "Aan jou terugbetaald", paysBackTitle: "Wat dit terugbetaalt", netLine: "{gross} betaald, {back} kwam terug: het kostte je {net}", netShort: "netto {net}", isPayback: "terugbetaling", partPayback: "{amount} terugbetaling",
    paidBackTotal: "Terugbetaald {amount}", paidBackLabel: "Aan jou terugbetaald", paidBackNote: "Uitgaven vóór terugbetalingen: {gross}",
    candidatesIn: "Ontvangen geld dat hierbij kan horen", candidatesOut: "Betalingen die dit kan terugbetalen", open_amount: "Nog open {amount}", noCandidates: "Niets past. Zoek op naam of omschrijving.",
    expectBack: "Terug te verwachten", splitBetween: "Gelijk delen met", peopleCount: { one: "{n} persoon", other: "{n} personen, inclusief ik" },
    makeShared: "Deze terugkerende kosten delen", sharedTitle: "Gedeelde terugkerende kosten", sharedHow: "Noem wie elke keer een deel betaalt. Hun betalingen worden vanzelf gekoppeld en je ziet wie betaald heeft.",
    people: "Personen", person: "Naam", share: "Hun deel", matchWords: "Gevonden aan", matchHint: "Naam of rekening op hun betalingen", addPerson: "Persoon toevoegen", sharedSub: "{merchant}, sinds {date}",
    makeGroup: "Hier een terugkerende groepsaankoop van maken", groupTitle: "Terugkerende groepsaankopen", groupHow: "Betalingen die na zo'n aankoop binnenkomen horen bij de laatste op of vóór hun datum.",
    days: "Binnen dagen", maxEach: "Hoogstens per persoon", words: "Alleen met deze woorden", wordsHint: "Optioneel, gescheiden door komma's", onlyDay: "Alleen aankopen op {day}", autoLink: "Vanzelf koppelen, zonder te vragen",
    when: "Wanneer", linking: "Koppelen", auto: "Vanzelf", asks: "Vraagt eerst", anyDay: "Elke dag", withinDays: "binnen {n} dagen", atMost: "hoogstens {amount}", noRules: "Nog geen. Open een betaling bij Transacties om er een toe te voegen.",
    linksTitle: "Gekoppelde terugbetalingen", noLinks: "Nog niets gekoppeld.", from: "Ontvangen van", how: "Hoe",
    owedTotal: "Nog te ontvangen: {amount}", paid: "{amount} betaald", ofPaid: "{paid} van {total}", oneOffTitle: "Eenmalig voorgeschoten", oneOffSub: "Betalingen waarbij je hebt aangegeven wat je terug verwacht.",
    expected: "Verwacht", received: "Ontvangen", stillOwed: "Nog open", noExpected: "Er wordt nu niets terugverwacht.", noShares: "Nog geen gedeelde terugkerende kosten.",
  },
  fx: {
    whatFor: "Waarvoor", addNote: "Omschrijving toevoegen", status: "Vaste last?", group: "Groep", perMonth: "Per maand", hidden: "Geen vaste lasten ({n})", restore: "Weer meetellen",
    state: { found: "Zoals gevonden", yes: "Vaste last", cancelled: "Opgezegd", no: "Geen vaste last" },
  },
});

// pay from your employer: salary and repaid expenses
STRINGS.en.employerWord = "your employer";
STRINGS.nl.employerWord = "je werkgever";
STRINGS.en.df = {
  title: "Pay from {name}", sub: "Your monthly salary stays income. A payment that repays something you bought for work is linked to that expense, and both drop out of income and spending.",
  status: { open: "To sort out", linked: "Linked", real: "Real income", salary: "Salary", all: "All" },
  linkSure: "Link the certain ones", noneSure: "Nothing is certain enough to link by itself", linkedN: { one: "{n} payment linked", other: "{n} payments linked" },
  findPayment: "Find a payment", suggested: "Suggested expenses", none: "No payments here.", noEmployer: "No payments from {name} in this profile. Your employer is set in rules.json in the Finance data folder.",
  noOption: "No expense or set of expenses has this amount. Search below.", findExpense: "Search expenses", close: "Close",
  searchHint: "Shop, words or amount", noExpense: "No open expense matches.", more: "{n} found, the newest {shown} shown",
  choose: "Choose", chosen: "Chosen {chosen} of {open} open", linkChosen: "Link chosen", skipped: { one: "{n} expense did not fit any more", other: "{n} expenses did not fit any more" },
  realIncome: "This is real income", undo: "Undo", isSalary: "This is salary", notSalary: "Not salary", open: "Open {amount}",
  reason: { exact: "Same amount", sum: "Adds up exactly", recent: "Within a month", work: "Likely work cost", several: "More than one fits", before: "Repaid this before", kind: "Repaid this kind before", refused: "You refused this before" },
};
STRINGS.nl.df = {
  title: "Geld van {name}", sub: "Je maandsalaris blijft inkomen. Een betaling die iets vergoedt dat je voor het werk kocht, koppel je aan die uitgave: beide tellen dan niet meer als inkomst of uitgave.",
  status: { open: "Uit te zoeken", linked: "Gekoppeld", real: "Echt inkomen", salary: "Salaris", all: "Alles" },
  linkSure: "De zekere koppelen", noneSure: "Niets is zeker genoeg om vanzelf te koppelen", linkedN: { one: "{n} betaling gekoppeld", other: "{n} betalingen gekoppeld" },
  findPayment: "Zoek een betaling", suggested: "Voorgestelde uitgaven", none: "Hier staan geen betalingen.", noEmployer: "Geen betalingen van {name} in dit profiel. Je werkgever stel je in via rules.json in de gegevensmap van Financiën.",
  noOption: "Geen uitgave of groep uitgaven heeft dit bedrag. Zoek hieronder.", findExpense: "Uitgaven zoeken", close: "Sluiten",
  searchHint: "Winkel, woorden of bedrag", noExpense: "Geen open uitgave gevonden.", more: "{n} gevonden, de nieuwste {shown} staan hier",
  choose: "Kiezen", chosen: "Gekozen {chosen} van {open} open", linkChosen: "Gekozen koppelen", skipped: { one: "{n} uitgave paste niet meer", other: "{n} uitgaven pasten niet meer" },
  realIncome: "Dit is echt inkomen", undo: "Ongedaan maken", isSalary: "Dit is salaris", notSalary: "Geen salaris", open: "Open {amount}",
  reason: { exact: "Zelfde bedrag", sum: "Telt precies op", recent: "Binnen een maand", work: "Waarschijnlijk werkkosten", several: "Meer dan één past", before: "Eerder terugbetaald", kind: "Zoiets eerder terugbetaald", refused: "Eerder door jou afgewezen" },
};

// costs the employer pays, money lent, declarations
STRINGS.en.cat.travelClaim = "Travel declaration paid back";
STRINGS.nl.cat.travelClaim = "Reisdeclaratie terugbetaald";
STRINGS.en.cat.workClaim = "Work expenses paid back";
STRINGS.nl.cat.workClaim = "Werkkosten terugbetaald";
STRINGS.en.cat.lent = "Money lent (to be paid back)";
STRINGS.nl.cat.lent = "Uitgeleend geld (komt terug)";
STRINGS.en.rule.travelDeclaration = "Travel declaration from your employer: money back for fuel and car costs, not income.";
STRINGS.nl.rule.travelDeclaration = "Reisdeclaratie van je werkgever: terugbetaling van brandstof- en autokosten, geen inkomen.";
STRINGS.en.rule.workDeclaration = "Declaration from your employer: money back for something you paid for work, not income.";
STRINGS.nl.rule.workDeclaration = "Declaratie van je werkgever: terugbetaling van iets dat je voor werk betaalde, geen inkomen.";
STRINGS.en.em = { title: "Financed by employer", sub: "Costs your employer pays. Mark a payment in its details.", totals: "Paid {paid}, reimbursed {back}, own cost {net}", paid: "Paid", reimbursed: "Reimbursed", own: "Own cost", state: "Status",
  status: { matched: "Reimbursed", partly: "Partly reimbursed", expected: "Expected to be financed, not yet matched" }, match: "Match reimbursements", none: "No payments are marked as financed.", mark: "Employer pays this",
  loans: "Money lent", loansSub: "Not spending. Set the repayment to the same category to close it.", lent: "Lent", repaid: "Paid back", noLoans: "No money lent out." };
STRINGS.nl.em = { title: "Door werkgever betaald", sub: "Kosten die je werkgever betaalt. Markeer een betaling in de details.", totals: "Betaald {paid}, vergoed {back}, eigen kosten {net}", paid: "Betaald", reimbursed: "Vergoed", own: "Eigen kosten", state: "Status",
  status: { matched: "Vergoed", partly: "Deels vergoed", expected: "Wordt naar verwachting vergoed, nog niet gekoppeld" }, match: "Vergoedingen koppelen", none: "Geen betalingen gemarkeerd als vergoed.", mark: "Werkgever betaalt dit",
  loans: "Uitgeleend geld", loansSub: "Geen uitgave. Zet de terugbetaling in dezelfde categorie om af te sluiten.", lent: "Uitgeleend", repaid: "Terugbetaald", noLoans: "Niets uitgeleend." };
STRINGS.en.lt = {"title":"Government letters","sub":"Letters saved from the MijnOverheid Berichtenbox, read on this PC.","importButton":"Import documents","checking":"Reading the letters...","found":"{fresh} new letters, {amounts} with an amount, {refs} with a payment reference. {duplicates} already there.","doImport":"Import {n} new letters","imported":"Imported {added}, already there {skipped}","listTitle":"What is paid and what is open","listSub":"Matched to your bank export by payment reference, or by the exact amount.","summary":"{count} open, {amount} still to pay.","none":"No letters to show.","show":{"open":"Open","amounts":"With an amount","all":"All letters"},"sender":"Sender","subject":"Subject","due":"Pay by","status":"Status","action":"Change","kind":{"pay":"To pay","receive":"To receive","info":"Information"},"st":{"paid":"Paid","partly":"Partly paid","likely":"Probably paid","open":"Open","done":"Marked done","ignored":"Ignored","none":"No amount"},"overdue":"Overdue","markPaid":"Done","ignore":"Ignore","undo":"Undo","correct":"Correct","guess":"Amounts and dates are read from the letter text: check them against the PDF."};
STRINGS.en.errors.lettersMissing = "No saved letters found in the letters folder.";
STRINGS.en.errors.lettersColumns = "The letters index has other columns than expected.";
STRINGS.en.errors.lettersFile = "That file is not there.";
STRINGS.nl.lt = {"title":"Overheidsbrieven","sub":"Brieven uit de MijnOverheid Berichtenbox, gelezen op deze pc.","importButton":"Documenten importeren","checking":"Brieven lezen...","found":"{fresh} nieuwe brieven, {amounts} met een bedrag, {refs} met een betalingskenmerk. {duplicates} stonden er al.","doImport":"{n} nieuwe brieven importeren","imported":"{added} geïmporteerd, {skipped} stonden er al","listTitle":"Wat betaald is en wat openstaat","listSub":"Gekoppeld aan je bankexport op betalingskenmerk, of op het exacte bedrag.","summary":"{count} open, nog {amount} te betalen.","none":"Geen brieven om te tonen.","show":{"open":"Open","amounts":"Met een bedrag","all":"Alle brieven"},"sender":"Afzender","subject":"Onderwerp","due":"Betalen vóór","status":"Status","action":"Wijzigen","kind":{"pay":"Te betalen","receive":"Te ontvangen","info":"Informatie"},"st":{"paid":"Betaald","partly":"Deels betaald","likely":"Waarschijnlijk betaald","open":"Open","done":"Afgehandeld","ignored":"Genegeerd","none":"Geen bedrag"},"overdue":"Te laat","markPaid":"Afgehandeld","ignore":"Negeren","undo":"Ongedaan maken","correct":"Verbeteren","guess":"Bedragen en datums komen uit de brieftekst: controleer ze met de PDF."};
STRINGS.nl.errors.lettersMissing = "Geen opgeslagen brieven gevonden in de brievenmap.";
STRINGS.nl.errors.lettersColumns = "De brievenindex heeft andere kolommen dan verwacht.";
STRINGS.nl.errors.lettersFile = "Dat bestand is er niet.";
STRINGS.nl.tabs.letters = "Brieven";
STRINGS.en.lt.pdf = "PDF";
STRINGS.nl.lt.pdf = "PDF";
Object.assign(STRINGS.en.lt, { reference: "Payment reference", editHint: "Correct what was read before importing; the import stores what you see here.", badRow: "Check the amount or reference of the letter of {date}." });
Object.assign(STRINGS.nl.lt, { reference: "Betalingskenmerk", editHint: "Verbeter wat gelezen is voordat je importeert; de import slaat op wat je hier ziet.", badRow: "Controleer het bedrag of kenmerk van de brief van {date}." });
Object.assign(STRINGS.en.ps, { other: "{n} other documents are not payment specifications and are left alone.", inBank: "In the bank on {date}" });
Object.assign(STRINGS.nl.ps, { other: "{n} andere documenten zijn geen betaalspecificatie en blijven buiten de import.", inBank: "Op de bank op {date}" });
// expected fixed costs
STRINGS.en.ex = {"title":"Expected against paid","sub":"What a letter or contract says each fixed cost should be, next to what the bank export shows.","add":"Add expected cost","look":"Look in Documents","save":"Save","edit":"Change","delete":"Delete","check":"Check and add","dismiss":"Not this one","kind":"Kind","payee":"Paid to","amount":"Amount","cadence":"How often","from":"From","to":"Until","link":"Fixed cost in the bank export","noLink":"Not linked","expected":"Expected","paid":"Paid","status":"Status","source":"Source","byHand":"Entered by hand","together":"one payment of {amount}","since":"from {date}","until":"until {date}","kinds":{"rent":"Rent","service":"Service costs","insurance":"Insurance","levy":"Municipal or water levy","energy":"Energy","other":"Other"},"cadences":{"month":"a month","quarter":"a quarter","year":"a year","once":"once"},"states":{"unlinked":"Not linked","unpaid":"No payment seen","matches":"Matches","differs":"Differs","sofar":"Being paid in terms","ended":"Ended"},"empty":"Nothing entered yet. Add a cost or look in Documents.","missing":"Fixed costs without an expected amount:","foundTitle":"Found in Documents ({n})","foundHint":"Read from the text of your letters. Check each one against the letter before you save it.","noneFound":"Nothing new found in Documents.","needValues":"Give who is paid and an amount such as 123,45.","deleteTitle":"Delete expected cost","deleteText":"Delete the expected cost for {payee}? Your transactions stay."};
STRINGS.nl.ex = {"title":"Verwacht tegenover betaald","sub":"Wat een brief of contract zegt dat elke vaste last is, naast wat de bankexport laat zien.","add":"Verwachte kosten toevoegen","look":"Zoek in Documenten","save":"Opslaan","edit":"Wijzigen","delete":"Verwijderen","check":"Controleren en toevoegen","dismiss":"Niet deze","kind":"Soort","payee":"Betaald aan","amount":"Bedrag","cadence":"Hoe vaak","from":"Vanaf","to":"Tot en met","link":"Vaste last in de bankexport","noLink":"Niet gekoppeld","expected":"Verwacht","paid":"Betaald","status":"Status","source":"Bron","byHand":"Met de hand ingevoerd","together":"één betaling van {amount}","since":"vanaf {date}","until":"tot en met {date}","kinds":{"rent":"Huur","service":"Servicekosten","insurance":"Verzekering","levy":"Gemeente- of waterschapsbelasting","energy":"Energie","other":"Overig"},"cadences":{"month":"per maand","quarter":"per kwartaal","year":"per jaar","once":"eenmalig"},"states":{"unlinked":"Niet gekoppeld","unpaid":"Geen betaling gezien","matches":"Klopt","differs":"Wijkt af","sofar":"Wordt in termijnen betaald","ended":"Beëindigd"},"empty":"Nog niets ingevoerd. Voeg kosten toe of zoek in Documenten.","missing":"Vaste lasten zonder verwacht bedrag:","foundTitle":"Gevonden in Documenten ({n})","foundHint":"Gelezen uit de tekst van je brieven. Controleer elk bedrag met de brief voordat je het opslaat.","noneFound":"Niets nieuws gevonden in Documenten.","needValues":"Vul in aan wie je betaalt en een bedrag zoals 123,45.","deleteTitle":"Verwachte kosten verwijderen","deleteText":"De verwachte kosten voor {payee} verwijderen? Je transacties blijven staan."};

// set aside: what is paid per month and what to put by
STRINGS.en.tabs.budget = "Set aside";
STRINGS.nl.tabs.budget = "Reserveren";
STRINGS.en.bg = {
  title: "Paid and to set aside", lead: "What was paid in each of the last twelve months, and the amount to put by per month so yearly and irregular costs are covered.",
  summary: "Set aside {month} a month ({year} a year) for these costs.", setAside: "Set aside / month", basisHead: "Based on", onHand: "Keep on hand", onHandSummary: "Keep {amount} on hand: each whole bill plus one month extra for health insurance, own risk and car.",
  how: "A repeating payment counts its latest price spread over its rhythm; other costs count what was paid this calendar year ({n} months so far; a cost paid now and then over at least twelve); an amount from your expected costs replaces both.",
  basis: { contract: "repeating payment", average: "average paid", expected: "expected cost", employer: "paid by your employer" },
  sub: { other: "Other", rent: "Rent", service: "Service costs", garage: "Garage and maintenance", parking: "Parking", fines: "Fines (CJIB)", road: "Road tax (motorrijtuigenbelasting)", wash: "Car wash",
    zorg: "Health insurance (zorgverzekering)", ownRisk: "Deductible (eigen risico) and own contribution", autoInsurance: "Car insurance", home: "Home and liability insurance", pharmacy: "Pharmacy", dentist: "Dentist", optician: "Optician", physio: "Physiotherapy", gp: "GP (huisarts)",
    water: "Water", municipal: "Municipal taxes (gemeentebelasting)", income: "Income tax (Belastingdienst)", energy: "Energy", mobile: "Mobile phone", internet: "Internet" },
};
STRINGS.nl.bg = {
  title: "Betaald en te reserveren", lead: "Wat in elk van de laatste twaalf maanden is betaald, en hoeveel je per maand opzij zet zodat jaarlijkse en onregelmatige kosten gedekt zijn.",
  summary: "Zet {month} per maand opzij ({year} per jaar) voor deze kosten.", setAside: "Reserveren / maand", basisHead: "Gebaseerd op", onHand: "Achter de hand", onHandSummary: "Houd {amount} achter de hand: elke hele rekening plus een maand extra voor zorgverzekering, eigen risico en auto.",
  how: "Een terugkerende betaling telt met de laatste prijs, verdeeld over het ritme; andere kosten met wat dit kalenderjaar is betaald (tot nu toe {n} maanden; een bedrag dat af en toe wordt betaald over minstens twaalf); een bedrag uit je verwachte kosten vervangt beide.",
  basis: { contract: "terugkerende betaling", average: "gemiddeld betaald", expected: "verwachte kosten", employer: "betaalt je werkgever" },
  sub: { other: "Overig", rent: "Huur", service: "Servicekosten", garage: "Garage en onderhoud", parking: "Parkeren", fines: "Boetes (CJIB)", road: "Motorrijtuigenbelasting", wash: "Autowassen",
    zorg: "Zorgverzekering", ownRisk: "Eigen risico en eigen bijdrage", autoInsurance: "Autoverzekering", home: "Inboedel-, opstal- en aansprakelijkheidsverzekering", pharmacy: "Apotheek", dentist: "Tandarts", optician: "Opticien", physio: "Fysiotherapie", gp: "Huisarts",
    water: "Water", municipal: "Gemeentebelasting", income: "Inkomstenbelasting", energy: "Energie", mobile: "Mobiele telefoon", internet: "Internet" },
};
STRINGS.en.ex.kinds.deductible = "Deductible (eigen risico)";
STRINGS.nl.ex.kinds.deductible = "Eigen risico";

// money fronted for others
Object.assign(STRINGS.en.pb.view, { assign: "Assign", fronted: "Fronted for others" });
Object.assign(STRINGS.nl.pb.view, { assign: "Toewijzen", fronted: "Voorgeschoten" });
STRINGS.en.fr = { category: "Fronted for others", categoryNote: "not counted as your cost", short: "{amount} fronted for others", make: "Fronted for someone", makeHow: "That part is not your cost. Leave the amount empty for everything.", all: "everything",
  title: "Fronted for others", sub: "Paid back and still open, per person. Money lent is shown here too.", total: "Fronted {fronted}, still open {open}", none: "Nothing fronted yet. Open a payment and choose \"Fronted for someone\".",
  open: "Open", more: "{amount} more than fronted", byHand: "Paid back by hand", undoHand: "Not paid back", received: "Money received",
  assignTitle: "Money received without a name", assignSub: "Say who sent it and, if you know it, which payment it pays back.", count: "{n} to look at", payment: "Pays back", noPayment: "No particular payment", assign: "Assign", skip: "Not for me to track", nothing: "Nothing to assign." };
STRINGS.nl.fr = { category: "Voorgeschoten voor anderen", categoryNote: "telt niet als jouw kosten", short: "{amount} voorgeschoten", make: "Voorgeschoten voor iemand", makeHow: "Dat deel zijn niet jouw kosten. Laat het bedrag leeg voor alles.", all: "alles",
  title: "Voorgeschoten voor anderen", sub: "Terugbetaald en nog open, per persoon. Uitgeleend geld staat hier ook.", total: "Voorgeschoten {fronted}, nog open {open}", none: "Nog niets voorgeschoten. Open een betaling en kies \"Voorgeschoten voor iemand\".",
  open: "Open", more: "{amount} meer dan voorgeschoten", byHand: "Met de hand terugbetaald", undoHand: "Toch niet terugbetaald", received: "Ontvangen geld",
  assignTitle: "Ontvangen geld zonder naam", assignSub: "Zeg wie het stuurde en, als je het weet, welke betaling het terugbetaalt.", count: "{n} om te bekijken", payment: "Betaalt terug", noPayment: "Geen bepaalde betaling", assign: "Toewijzen", skip: "Niet bijhouden", nothing: "Niets toe te wijzen." };
Object.assign(STRINGS.en.fr, { older: "Show older years too", thisYear: "This year only", showing: "Showing {shown} of {total}" });
Object.assign(STRINGS.nl.fr, { older: "Ook oudere jaren tonen", thisYear: "Alleen dit jaar", showing: "{shown} van {total} getoond" });

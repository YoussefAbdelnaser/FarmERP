import type { AccountType } from "@/generated/prisma/enums";

/**
 * Default chart of accounts seeded on first setup. You can add accounts in the app;
 * the posting engine only relies on the accounts that carry a systemKey.
 */
export interface ChartAccount {
  code: string;
  name: string;
  nameAr: string;
  type: AccountType;
  parent?: string;
  header?: boolean;
  systemKey?: string;
}

export const DEFAULT_CHART: ChartAccount[] = [
  { code: "1000", name: "Assets", nameAr: "الأصول", type: "ASSET", header: true },
  { code: "1100", name: "Cash and cash equivalents", nameAr: "النقدية وما في حكمها", type: "ASSET", parent: "1000", header: true },
  { code: "1110", name: "Cash box", nameAr: "الخزينة", type: "ASSET", parent: "1100", systemKey: "CASH_BOX" },
  { code: "1120", name: "Bank account", nameAr: "الحساب البنكي", type: "ASSET", parent: "1100", systemKey: "BANK" },
  { code: "1130", name: "InstaPay", nameAr: "إنستاباي", type: "ASSET", parent: "1100", systemKey: "INSTAPAY" },
  { code: "1140", name: "Vodafone Cash wallet", nameAr: "محفظة فودافون كاش", type: "ASSET", parent: "1100", systemKey: "VODAFONE_CASH" },
  { code: "1200", name: "Accounts receivable", nameAr: "العملاء (ذمم مدينة)", type: "ASSET", parent: "1000", systemKey: "ACCOUNTS_RECEIVABLE" },
  { code: "1250", name: "Employee advances", nameAr: "سلف العاملين", type: "ASSET", parent: "1000", systemKey: "EMPLOYEE_ADVANCES" },
  { code: "1260", name: "Supplier advances", nameAr: "دفعات مقدمة للموردين", type: "ASSET", parent: "1000", systemKey: "SUPPLIER_ADVANCES" },
  { code: "1300", name: "Inventory", nameAr: "المخزون", type: "ASSET", parent: "1000", header: true },
  { code: "1310", name: "Feed inventory", nameAr: "مخزون الأعلاف", type: "ASSET", parent: "1300", systemKey: "INV_FEED" },
  { code: "1320", name: "Fertilizer inventory", nameAr: "مخزون الأسمدة", type: "ASSET", parent: "1300", systemKey: "INV_FERTILIZER" },
  { code: "1330", name: "Pesticide inventory", nameAr: "مخزون المبيدات", type: "ASSET", parent: "1300", systemKey: "INV_PESTICIDE" },
  { code: "1340", name: "Seed inventory", nameAr: "مخزون التقاوي", type: "ASSET", parent: "1300", systemKey: "INV_SEED" },
  { code: "1350", name: "Veterinary medicine inventory", nameAr: "مخزون الأدوية البيطرية", type: "ASSET", parent: "1300", systemKey: "INV_VET" },
  { code: "1360", name: "Fuel inventory", nameAr: "مخزون الوقود", type: "ASSET", parent: "1300", systemKey: "INV_FUEL" },
  { code: "1370", name: "Spare parts inventory", nameAr: "مخزون قطع الغيار", type: "ASSET", parent: "1300", systemKey: "INV_SPARES" },
  { code: "1380", name: "Construction materials inventory", nameAr: "مخزون مواد البناء", type: "ASSET", parent: "1300", systemKey: "INV_CONSTRUCTION" },
  { code: "1390", name: "General supplies inventory", nameAr: "مخزون مستلزمات عامة", type: "ASSET", parent: "1300", systemKey: "INV_GENERAL" },
  { code: "1395", name: "Tools and small equipment", nameAr: "عدد ومعدات صغيرة", type: "ASSET", parent: "1300", systemKey: "INV_EQUIPMENT" },
  { code: "1400", name: "Biological assets", nameAr: "الأصول الحيوية", type: "ASSET", parent: "1000", header: true },
  { code: "1410", name: "Livestock under fattening", nameAr: "ماشية تحت التسمين", type: "ASSET", parent: "1400", systemKey: "LIVESTOCK" },
  { code: "1450", name: "Crops in progress", nameAr: "محاصيل تحت التشغيل", type: "ASSET", parent: "1400", systemKey: "CROPS_IN_PROGRESS" },
  { code: "1500", name: "Fixed assets", nameAr: "الأصول الثابتة", type: "ASSET", parent: "1000", header: true },
  { code: "1510", name: "Machinery and equipment", nameAr: "آلات ومعدات", type: "ASSET", parent: "1500", systemKey: "FA_MACHINERY" },
  { code: "1520", name: "Buildings and structures", nameAr: "مباني وإنشاءات", type: "ASSET", parent: "1500", systemKey: "FA_BUILDINGS" },
  { code: "1530", name: "Vehicles", nameAr: "سيارات", type: "ASSET", parent: "1500", systemKey: "FA_VEHICLES" },
  { code: "1540", name: "Irrigation infrastructure", nameAr: "شبكات الري", type: "ASSET", parent: "1500", systemKey: "FA_IRRIGATION" },
  { code: "1590", name: "Accumulated depreciation", nameAr: "مجمع الإهلاك", type: "ASSET", parent: "1500", systemKey: "ACCUM_DEPRECIATION" },

  { code: "2000", name: "Liabilities", nameAr: "الالتزامات", type: "LIABILITY", header: true },
  { code: "2100", name: "Accounts payable", nameAr: "الموردين (ذمم دائنة)", type: "LIABILITY", parent: "2000", systemKey: "ACCOUNTS_PAYABLE" },
  { code: "2200", name: "Salaries payable", nameAr: "أجور مستحقة", type: "LIABILITY", parent: "2000", systemKey: "SALARIES_PAYABLE" },
  { code: "2300", name: "Customer advances", nameAr: "دفعات مقدمة من العملاء", type: "LIABILITY", parent: "2000", systemKey: "CUSTOMER_ADVANCES" },
  { code: "2400", name: "Other payables", nameAr: "دائنون آخرون", type: "LIABILITY", parent: "2000", systemKey: "OTHER_PAYABLES" },

  { code: "3000", name: "Equity", nameAr: "حقوق الملكية", type: "EQUITY", header: true },
  { code: "3100", name: "Owner capital", nameAr: "رأس مال المالك", type: "EQUITY", parent: "3000", systemKey: "OWNER_CAPITAL" },
  { code: "3200", name: "Owner drawings", nameAr: "مسحوبات المالك", type: "EQUITY", parent: "3000", systemKey: "OWNER_DRAWINGS" },
  { code: "3300", name: "Opening balance equity", nameAr: "أرصدة افتتاحية", type: "EQUITY", parent: "3000", systemKey: "OPENING_EQUITY" },
  { code: "3900", name: "Retained earnings", nameAr: "أرباح محتجزة", type: "EQUITY", parent: "3000", systemKey: "RETAINED_EARNINGS" },

  { code: "4000", name: "Revenue", nameAr: "الإيرادات", type: "REVENUE", header: true },
  { code: "4100", name: "Livestock sales", nameAr: "مبيعات الماشية", type: "REVENUE", parent: "4000", systemKey: "REV_LIVESTOCK" },
  { code: "4200", name: "Crop sales", nameAr: "مبيعات المحاصيل", type: "REVENUE", parent: "4000", systemKey: "REV_CROPS" },
  { code: "4300", name: "Fruit sales", nameAr: "مبيعات الفاكهة", type: "REVENUE", parent: "4000", systemKey: "REV_FRUIT" },
  { code: "4400", name: "Land rent income", nameAr: "إيراد إيجار الأرض", type: "REVENUE", parent: "4000", systemKey: "REV_LAND_RENT" },
  { code: "4500", name: "Other farm product sales", nameAr: "مبيعات منتجات أخرى", type: "REVENUE", parent: "4000", systemKey: "REV_OTHER_PRODUCTS" },
  { code: "4900", name: "Other income", nameAr: "إيرادات أخرى", type: "REVENUE", parent: "4000", systemKey: "REV_OTHER" },

  { code: "5000", name: "Cost of sales", nameAr: "تكلفة المبيعات", type: "EXPENSE", header: true },
  { code: "5100", name: "Cost of livestock sold", nameAr: "تكلفة الماشية المباعة", type: "EXPENSE", parent: "5000", systemKey: "COGS_LIVESTOCK" },
  { code: "5200", name: "Cost of crops sold", nameAr: "تكلفة المحاصيل المباعة", type: "EXPENSE", parent: "5000", systemKey: "COGS_CROPS" },
  { code: "5300", name: "Livestock mortality loss", nameAr: "خسائر نفوق الماشية", type: "EXPENSE", parent: "5000", systemKey: "LIVESTOCK_MORTALITY" },
  { code: "5400", name: "Cost of inventory sold", nameAr: "تكلفة مخزون مباع", type: "EXPENSE", parent: "5000", systemKey: "COGS_INVENTORY" },

  { code: "6000", name: "Operating expenses", nameAr: "المصروفات التشغيلية", type: "EXPENSE", header: true },
  { code: "6100", name: "Animal feed (not capitalised)", nameAr: "أعلاف (غير محملة على دفعات)", type: "EXPENSE", parent: "6000", systemKey: "EXP_FEED" },
  { code: "6110", name: "Veterinary services", nameAr: "خدمات بيطرية", type: "EXPENSE", parent: "6000", systemKey: "EXP_VET_SERVICES" },
  { code: "6120", name: "Medicines and vaccinations", nameAr: "أدوية وتحصينات", type: "EXPENSE", parent: "6000", systemKey: "EXP_MEDICINES" },
  { code: "6200", name: "Fertilizers", nameAr: "أسمدة", type: "EXPENSE", parent: "6000", systemKey: "EXP_FERTILIZERS" },
  { code: "6210", name: "Pesticides", nameAr: "مبيدات", type: "EXPENSE", parent: "6000", systemKey: "EXP_PESTICIDES" },
  { code: "6220", name: "Seeds", nameAr: "تقاوي", type: "EXPENSE", parent: "6000", systemKey: "EXP_SEEDS" },
  { code: "6300", name: "Labour and salaries", nameAr: "أجور ومرتبات", type: "EXPENSE", parent: "6000", systemKey: "EXP_SALARIES" },
  { code: "6400", name: "Fuel", nameAr: "وقود", type: "EXPENSE", parent: "6000", systemKey: "EXP_FUEL" },
  { code: "6410", name: "Electricity", nameAr: "كهرباء", type: "EXPENSE", parent: "6000", systemKey: "EXP_ELECTRICITY" },
  { code: "6420", name: "Irrigation and water", nameAr: "ري ومياه", type: "EXPENSE", parent: "6000", systemKey: "EXP_IRRIGATION" },
  { code: "6500", name: "Equipment maintenance", nameAr: "صيانة معدات", type: "EXPENSE", parent: "6000", systemKey: "EXP_MAINTENANCE" },
  { code: "6510", name: "Machinery rental", nameAr: "إيجار معدات", type: "EXPENSE", parent: "6000", systemKey: "EXP_MACHINERY_RENTAL" },
  { code: "6520", name: "Transportation", nameAr: "نقل ومواصلات", type: "EXPENSE", parent: "6000", systemKey: "EXP_TRANSPORT" },
  { code: "6530", name: "Construction and repairs", nameAr: "إنشاءات وإصلاحات", type: "EXPENSE", parent: "6000", systemKey: "EXP_CONSTRUCTION" },
  { code: "6600", name: "Administrative expenses", nameAr: "مصروفات إدارية", type: "EXPENSE", parent: "6000", systemKey: "EXP_ADMIN" },
  { code: "6700", name: "Depreciation", nameAr: "إهلاك", type: "EXPENSE", parent: "6000", systemKey: "EXP_DEPRECIATION" },
  { code: "6800", name: "Inventory losses and adjustments", nameAr: "فروق وخسائر المخزون", type: "EXPENSE", parent: "6000", systemKey: "INVENTORY_ADJUSTMENT" },
  { code: "6900", name: "Miscellaneous expenses", nameAr: "مصروفات متنوعة", type: "EXPENSE", parent: "6000", systemKey: "EXP_MISC" },
];

/** Expense categories offered on the expense form, each mapped to an account by systemKey. */
export const DEFAULT_EXPENSE_CATEGORIES: { key: string; name: string; nameAr: string; account: string }[] = [
  { key: "livestock_purchases", name: "Livestock purchases", nameAr: "شراء ماشية", account: "LIVESTOCK" },
  { key: "animal_feed", name: "Animal feed", nameAr: "أعلاف", account: "EXP_FEED" },
  { key: "veterinary_services", name: "Veterinary services", nameAr: "خدمات بيطرية", account: "EXP_VET_SERVICES" },
  { key: "medicines", name: "Medicines and vaccinations", nameAr: "أدوية وتحصينات", account: "EXP_MEDICINES" },
  { key: "fertilizers", name: "Agricultural fertilizers", nameAr: "أسمدة زراعية", account: "EXP_FERTILIZERS" },
  { key: "pesticides", name: "Pesticides", nameAr: "مبيدات", account: "EXP_PESTICIDES" },
  { key: "seeds", name: "Seeds", nameAr: "تقاوي", account: "EXP_SEEDS" },
  { key: "labor", name: "Labour and salaries", nameAr: "أجور ومرتبات", account: "EXP_SALARIES" },
  { key: "fuel", name: "Fuel", nameAr: "وقود", account: "EXP_FUEL" },
  { key: "electricity", name: "Electricity", nameAr: "كهرباء", account: "EXP_ELECTRICITY" },
  { key: "irrigation", name: "Irrigation and water", nameAr: "ري ومياه", account: "EXP_IRRIGATION" },
  { key: "maintenance", name: "Equipment maintenance", nameAr: "صيانة معدات", account: "EXP_MAINTENANCE" },
  { key: "machinery", name: "Machinery rental", nameAr: "إيجار معدات", account: "EXP_MACHINERY_RENTAL" },
  { key: "transportation", name: "Transportation", nameAr: "نقل", account: "EXP_TRANSPORT" },
  { key: "construction", name: "Construction", nameAr: "إنشاءات", account: "EXP_CONSTRUCTION" },
  { key: "administrative", name: "Administrative expenses", nameAr: "مصروفات إدارية", account: "EXP_ADMIN" },
  { key: "miscellaneous", name: "Miscellaneous", nameAr: "متنوعة", account: "EXP_MISC" },
];

/** Inventory categories with the asset account that holds their value. */
export const DEFAULT_INVENTORY_CATEGORIES: {
  key: string; name: string; nameAr: string; account: string; consumption?: string; isFeed?: boolean; isMedicine?: boolean;
}[] = [
  { key: "animal_feed", name: "Animal feed", nameAr: "أعلاف", account: "INV_FEED", consumption: "EXP_FEED", isFeed: true },
  { key: "silage", name: "Silage", nameAr: "سيلاج", account: "INV_FEED", consumption: "EXP_FEED", isFeed: true },
  { key: "hay_fodder", name: "Hay and fodder", nameAr: "دريس وعلف أخضر", account: "INV_FEED", consumption: "EXP_FEED", isFeed: true },
  { key: "concentrates", name: "Concentrates", nameAr: "علف مركز", account: "INV_FEED", consumption: "EXP_FEED", isFeed: true },
  { key: "wheat_straw", name: "Wheat straw", nameAr: "تبن قمح", account: "INV_FEED", consumption: "EXP_FEED", isFeed: true },
  { key: "fertilizers", name: "Fertilizers", nameAr: "أسمدة", account: "INV_FERTILIZER", consumption: "EXP_FERTILIZERS" },
  { key: "pesticides", name: "Pesticides", nameAr: "مبيدات", account: "INV_PESTICIDE", consumption: "EXP_PESTICIDES" },
  { key: "seeds", name: "Seeds", nameAr: "تقاوي", account: "INV_SEED", consumption: "EXP_SEEDS" },
  { key: "vet_medicines", name: "Veterinary medicines", nameAr: "أدوية بيطرية", account: "INV_VET", consumption: "EXP_MEDICINES", isMedicine: true },
  { key: "equipment", name: "Agricultural equipment", nameAr: "معدات زراعية", account: "INV_EQUIPMENT", consumption: "EXP_MAINTENANCE" },
  { key: "spare_parts", name: "Spare parts", nameAr: "قطع غيار", account: "INV_SPARES", consumption: "EXP_MAINTENANCE" },
  { key: "fuel", name: "Fuel", nameAr: "وقود", account: "INV_FUEL", consumption: "EXP_FUEL" },
  { key: "construction", name: "Construction materials", nameAr: "مواد بناء", account: "INV_CONSTRUCTION", consumption: "EXP_CONSTRUCTION" },
  { key: "general", name: "General supplies", nameAr: "مستلزمات عامة", account: "INV_GENERAL", consumption: "EXP_MISC" },
];

export const DEFAULT_SPECIES = [
  { key: "buffalo", name: "Buffalo", nameAr: "جاموس" },
  { key: "cattle", name: "Cattle", nameAr: "أبقار" },
  { key: "sheep", name: "Sheep", nameAr: "أغنام" },
  { key: "goat", name: "Goats", nameAr: "ماعز" },
  { key: "other", name: "Other livestock", nameAr: "ماشية أخرى" },
];

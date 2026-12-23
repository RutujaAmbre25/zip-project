import { LanguageCode, NavTab } from '../types/atelier';

export interface TranslationPack {
  nav: Record<NavTab, string>;
  common: {
    searchPlaceholder: string;
    newOrder: string;
    newCustomer: string;
    recordPayment: string;
    addMaterial: string;
    exportCsv: string;
    close: string;
    save: string;
    cancel: string;
    reminders: string;
    noNotifications: string;
  };
  headers: Record<NavTab, { title: string; subtitle: string }>;
}

export const TRANSLATIONS: Record<LanguageCode, TranslationPack> = {
  en: {
    nav: {
      dashboard: 'Dashboard',
      customers: 'Customers',
      orders: 'Orders',
      workboard: 'Workboard',
      inventory: 'Inventory',
      payments: 'Payments',
      deliveries: 'Deliveries',
      reports: 'Reports',
      settings: 'Settings',
    },
    common: {
      searchPlaceholder: 'Search orders, customers, or items...',
      newOrder: 'New Order',
      newCustomer: 'New Customer',
      recordPayment: 'Record Payment',
      addMaterial: 'Add Material',
      exportCsv: 'Export CSV',
      close: 'Close',
      save: 'Save',
      cancel: 'Cancel',
      reminders: 'In-App Reminders',
      noNotifications: 'All urgent deliveries are acknowledged.',
    },
    headers: {
      dashboard: {
        title: 'Aria Atelier & Tailoring',
        subtitle: 'Manage client fittings, track custom garment production, and monitor atelier revenue.',
      },
      customers: {
        title: 'Customer Directory & Measurements',
        subtitle: 'Manage atelier clients, precise anatomical measurements, and historical orders.',
      },
      orders: {
        title: 'Orders Management',
        subtitle: 'Track bespoke commissions, design revisions, measurement snapshots, and production milestones.',
      },
      workboard: {
        title: 'Production Workboard',
        subtitle: 'Manage garment tailoring stages, employee workload, and task allocations.',
      },
      inventory: {
        title: 'Inventory Management',
        subtitle: 'Monitor fabric bolts, silk linings, trims, stock movements, and low-stock replenishment alerts.',
      },
      payments: {
        title: 'Payments & Billing',
        subtitle: 'Track collections, outstanding balances, and client advances across all atelier orders.',
      },
      deliveries: {
        title: 'Deliveries & Handover',
        subtitle: 'Coordinate due-today pickups, overdue follow-ups, final fittings, and handover notes.',
      },
      reports: {
        title: 'Reports & Analytics',
        subtitle: 'Comprehensive financial and operational performance insights.',
      },
      settings: {
        title: 'Atelier Settings & Administration',
        subtitle: 'Configure shop profile, staff roles, localization preferences, and operational audit logs.',
      },
    },
  },
  es: {
    nav: {
      dashboard: 'Panel',
      customers: 'Clientes',
      orders: 'Pedidos',
      workboard: 'Taller',
      inventory: 'Inventario',
      payments: 'Pagos',
      deliveries: 'Entregas',
      reports: 'Informes',
      settings: 'Ajustes',
    },
    common: {
      searchPlaceholder: 'Buscar pedidos, clientes o materiales...',
      newOrder: 'Nuevo Pedido',
      newCustomer: 'Nuevo Cliente',
      recordPayment: 'Registrar Pago',
      addMaterial: 'Agregar Material',
      exportCsv: 'Exportar CSV',
      close: 'Cerrar',
      save: 'Guardar',
      cancel: 'Cancelar',
      reminders: 'Recordatorios',
      noNotifications: 'Todas las entregas urgentes han sido revisadas.',
    },
    headers: {
      dashboard: {
        title: 'Aria Atelier & Sastrería',
        subtitle: 'Gestione pruebas de clientes, producción a medida e ingresos del taller.',
      },
      customers: {
        title: 'Directorio de Clientes y Medidas',
        subtitle: 'Administre clientes, historial de medidas por versión y pedidos anteriores.',
      },
      orders: {
        title: 'Gestión de Pedidos',
        subtitle: 'Supervise encargos a medida, diseños aprobados y etapas de confección.',
      },
      workboard: {
        title: 'Tablero de Producción',
        subtitle: 'Gestione etapas de sastrería, carga laboral y asignación de tareas.',
      },
      inventory: {
        title: 'Gestión de Inventario',
        subtitle: 'Controle telas, forros, avíos, movimientos de stock y alertas de reposición.',
      },
      payments: {
        title: 'Pagos y Facturación',
        subtitle: 'Controle cobros, saldos pendientes y anticipos en todos los pedidos.',
      },
      deliveries: {
        title: 'Entregas y Despacho',
        subtitle: 'Coordine entregas de hoy, pedidos atrasados y notas de entrega.',
      },
      reports: {
        title: 'Informes y Analítica',
        subtitle: 'Indicadores financieros y operativos del taller.',
      },
      settings: {
        title: 'Configuración y Administración',
        subtitle: 'Configure el perfil del taller, roles de personal, idioma y auditoría.',
      },
    },
  },
  fr: {
    nav: {
      dashboard: 'Tableau de bord',
      customers: 'Clients',
      orders: 'Commandes',
      workboard: 'Atelier',
      inventory: 'Inventaire',
      payments: 'Paiements',
      deliveries: 'Livraisons',
      reports: 'Rapports',
      settings: 'Paramètres',
    },
    common: {
      searchPlaceholder: 'Rechercher commandes, clients ou articles...',
      newOrder: 'Nouvelle commande',
      newCustomer: 'Nouveau client',
      recordPayment: 'Enregistrer paiement',
      addMaterial: 'Ajouter matière',
      exportCsv: 'Exporter CSV',
      close: 'Fermer',
      save: 'Enregistrer',
      cancel: 'Annuler',
      reminders: 'Rappels',
      noNotifications: 'Toutes les livraisons urgentes ont été vérifiées.',
    },
    headers: {
      dashboard: {
        title: 'Aria Atelier & Haute Couture',
        subtitle: 'Gérez les essayages, suivez la confection sur mesure et les revenus.',
      },
      customers: {
        title: 'Clients & Mensurations',
        subtitle: 'Gérez les fiches clients, versions de mesures et historique des commandes.',
      },
      orders: {
        title: 'Gestion des Commandes',
        subtitle: 'Suivez les commandes sur mesure, croquis, tissus et étapes de production.',
      },
      workboard: {
        title: 'Tableau de Production',
        subtitle: 'Coordonnez les étapes de coupe, couture, essayage et charge des tailleurs.',
      },
      inventory: {
        title: 'Gestion des Stocks',
        subtitle: 'Suivez les tissus, doublures, mercerie et alertes de réapprovisionnement.',
      },
      payments: {
        title: 'Paiements & Facturation',
        subtitle: 'Suivez les encaissements, acomptes et soldes clients.',
      },
      deliveries: {
        title: 'Livraisons & Remises',
        subtitle: 'Organisez les remises du jour, retards et notes de livraison.',
      },
      reports: {
        title: 'Rapports & Analyses',
        subtitle: 'Performances financières et opérationnelles de la maison.',
      },
      settings: {
        title: 'Paramètres & Administration',
        subtitle: 'Profil de la maison, rôles d’équipe, langue et journal d’audit.',
      },
    },
  },
  hi: {
    nav: {
      dashboard: 'डैशबोर्ड',
      customers: 'ग्राहक',
      orders: 'ऑर्डर',
      workboard: 'वर्कबोर्ड',
      inventory: 'इन्वेंटरी',
      payments: 'भुगतान',
      deliveries: 'डिलीवरी',
      reports: 'रिपोर्ट',
      settings: 'सेटिंग्स',
    },
    common: {
      searchPlaceholder: 'ऑर्डर, ग्राहक या सामग्री खोजें...',
      newOrder: 'नया ऑर्डर',
      newCustomer: 'नया ग्राहक',
      recordPayment: 'भुगतान दर्ज करें',
      addMaterial: 'सामग्री जोड़ें',
      exportCsv: 'CSV निर्यात करें',
      close: 'बंद करें',
      save: 'सहेजें',
      cancel: 'रद्द करें',
      reminders: 'रिमाइंडर',
      noNotifications: 'सभी आवश्यक डिलीवरी की समीक्षा हो चुकी है।',
    },
    headers: {
      dashboard: {
        title: 'आर्या एटेलियर एंड टेलरिंग',
        subtitle: 'ग्राहक फिटिंग, कस्टम सिलाई प्रगति और राजस्व की निगरानी करें।',
      },
      customers: {
        title: 'ग्राहक निर्देशिका और नाप',
        subtitle: 'ग्राहक प्रोफ़ाइल, दिनांकित नाप संस्करण और ऑर्डर इतिहास प्रबंधित करें।',
      },
      orders: {
        title: 'ऑर्डर प्रबंधन',
        subtitle: 'सिलाई ऑर्डर, डिज़ाइन संदर्भ और उत्पादन चरणों को ट्रैक करें।',
      },
      workboard: {
        title: 'उत्पादन वर्कबोर्ड',
        subtitle: 'सिलाई चरण, कारीगर कार्यभार और कार्य आवंटन प्रबंधित करें।',
      },
      inventory: {
        title: 'इन्वेंटरी प्रबंधन',
        subtitle: 'कपड़ा, अस्तर, बटन और कम-स्टॉक अलर्ट देखें।',
      },
      payments: {
        title: 'भुगतान और बिलिंग',
        subtitle: 'अग्रिम, शेष राशि और रसीदें ट्रैक करें।',
      },
      deliveries: {
        title: 'डिलीवरी और हैंडओवर',
        subtitle: 'आज की डिलीवरी, विलंबित ऑर्डर और हैंडओवर नोट्स देखें।',
      },
      reports: {
        title: 'रिपोर्ट और विश्लेषण',
        subtitle: 'व्यावसायिक बिक्री और उत्पादन प्रदर्शन सारांश।',
      },
      settings: {
        title: 'दुकान सेटिंग्स और प्रशासन',
        subtitle: 'दुकान प्रोफ़ाइल, स्टाफ भूमिकाएँ, भाषा और ऑडिट लॉग कॉन्फ़िगर करें।',
      },
    },
  },
  mr: {
    nav: {
      dashboard: 'डॅशबोर्ड',
      customers: 'ग्राहक',
      orders: 'ऑर्डर्स',
      workboard: 'वर्कबोर्ड',
      inventory: 'साठा',
      payments: 'देयके',
      deliveries: 'डिलिव्हरी',
      reports: 'अहवाल',
      settings: 'सेटिंग्ज',
    },
    common: {
      searchPlaceholder: 'ऑर्डर, ग्राहक किंवा साहित्य शोधा...',
      newOrder: 'नवीन ऑर्डर',
      newCustomer: 'नवीन ग्राहक',
      recordPayment: 'देयक नोंदवा',
      addMaterial: 'साहित्य जोडा',
      exportCsv: 'CSV निर्यात करा',
      close: 'बंद करा',
      save: 'जतन करा',
      cancel: 'रद्द करा',
      reminders: 'स्मरणपत्रे',
      noNotifications: 'सर्व तातडीच्या डिलिव्हरी तपासल्या आहेत.',
    },
    headers: {
      dashboard: {
        title: 'आर्या बुटीक आणि टेलरिंग',
        subtitle: 'ग्राहक फिटिंग, कस्टम कपडे उत्पादन आणि उत्पन्न व्यवस्थापित करा.',
      },
      customers: {
        title: 'ग्राहक यादी आणि मापे',
        subtitle: 'ग्राहक तपशील, अचूक मापांच्या आवृत्त्या आणि मागील ऑर्डर्स पहा.',
      },
      orders: {
        title: 'ऑर्डर व्यवस्थापन',
        subtitle: 'शिवणकाम ऑर्डर्स, डिझाइन नोंदी आणि कामाचे टप्पे पहा.',
      },
      workboard: {
        title: 'उत्पादन वर्कबोर्ड',
        subtitle: 'कटिंग, शिलाई टप्पे आणि कारागिरांचे कामाचे वाटप व्यवस्थापित करा.',
      },
      inventory: {
        title: 'साठा व्यवस्थापन',
        subtitle: 'कापड, अस्तर, बटणे आणि कमी साठ्याची सूचना पहा.',
      },
      payments: {
        title: 'देयके आणि बिलिंग',
        subtitle: 'आगाऊ रक्कम, थकबाकी आणि पावत्या व्यवस्थापित करा.',
      },
      deliveries: {
        title: 'डिलिव्हरी आणि हस्तांतरण',
        subtitle: 'आजच्या डिलिव्हरी, विलंबित ऑर्डर्स आणि हस्तांतरण नोंदी पहा.',
      },
      reports: {
        title: 'अहवाल आणि विश्लेषण',
        subtitle: 'व्यवसाय विक्री आणि उत्पादन कामगिरीचे सखोल विश्लेषण.',
      },
      settings: {
        title: 'दुकान सेटिंग्ज आणि प्रशासन',
        subtitle: 'दुकान प्रोफाइल, कर्मचारी भूमिका, भाषा आणि ऑडिट लॉग सेट करा.',
      },
    },
  },
};

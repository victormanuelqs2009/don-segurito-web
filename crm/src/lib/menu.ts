export type ItemMenu = { href: string; nombre: string; icono: string; soloAdmin?: boolean };

export const MENU_PRINCIPAL: ItemMenu[] = [
  { href: "/", nombre: "Inicio", icono: "inicio" },
  { href: "/ordenes", nombre: "Órdenes", icono: "ordenes" },
  { href: "/agenda", nombre: "Agenda", icono: "agenda" },
  { href: "/clientes", nombre: "Contactos", icono: "clientes" },
];

export const MENU_ADMIN: ItemMenu[] = [
  { href: "/whatsapp", nombre: "WhatsApp", icono: "whatsapp", soloAdmin: true },
  { href: "/finanzas", nombre: "Finanzas", icono: "finanzas", soloAdmin: true },
  { href: "/campanas", nombre: "Campañas", icono: "campanas", soloAdmin: true },
  { href: "/comisiones", nombre: "Comisiones", icono: "comisiones", soloAdmin: true },
  { href: "/administracion", nombre: "Administración", icono: "admin", soloAdmin: true },
];

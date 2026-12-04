// The invoices API — the downstream resource server most prototypes call.
//
//   GET    /invoices          needs invoices:read    a user sees their own company's invoices; a service sees every customer's
//   DELETE /invoices/:id      needs invoices:write
//   POST   /invoices/:id/pay  needs invoices:pay
//
// Every token is verified with the audience checked by jose itself (see api.mjs). Invoices belong to customers;
// a user belongs to the customer named by their email domain (priya@company.com → company.com).
import { startResourceServer, isService } from './api.mjs';

const seed = () => new Map([
  ['8811', { id: '8811', customer: 'company.com', total: 1200, paid: false }],
  ['8812', { id: '8812', customer: 'company.com', total: 430, paid: false }],
  ['8813', { id: '8813', customer: 'company.com', total: 75, paid: false }],
  ['9101', { id: '9101', customer: 'another-customer.com', total: 5200, paid: false }],
  ['9102', { id: '9102', customer: 'another-customer.com', total: 880, paid: false }],
]);

const customerOf = (claims) => (isService(claims) ? null : String(claims.sub).split('@')[1]);
const visible = (claims, inv) => isService(claims) || inv.customer === customerOf(claims);

export async function startInvoicesApi({ issuer, naive = false, verify = 'jwt', introspector, quiet = true } = {}) {
  const invoices = seed();
  const one = (claims, id) => {
    const inv = invoices.get(id);
    return inv && visible(claims, inv) ? inv : null;
  };
  const routes = [
    {
      method: 'GET', path: /^\/invoices$/, needs: 'invoices:read',
      handle: async ({ claims }) => ({ status: 200, body: { invoices: [...invoices.values()].filter((i) => visible(claims, i)) } }),
    },
    {
      method: 'DELETE', path: /^\/invoices\/([^/]+)$/, needs: 'invoices:write',
      handle: async ({ claims, match }) => {
        if (!one(claims, match[1])) return { status: 404, body: { error: 'not_found' } };
        invoices.delete(match[1]);
        return { status: 204 };
      },
    },
    {
      method: 'POST', path: /^\/invoices\/([^/]+)\/pay$/, needs: 'invoices:pay',
      handle: async ({ claims, match }) => {
        const inv = one(claims, match[1]);
        if (!inv) return { status: 404, body: { error: 'not_found' } };
        inv.paid = true;
        return { status: 200, body: inv };
      },
    },
  ];
  return startResourceServer({ issuer, routes, naive, verify, introspector, quiet, scopesSupported: ['invoices:read', 'invoices:write', 'invoices:pay'] });
}

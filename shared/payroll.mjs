// The payroll API — a second resource server, holding what an invoices agent should never reach.
//
//   GET /payroll   needs payroll:read
import { startResourceServer } from './api.mjs';

export async function startPayrollApi({ issuer, quiet = true } = {}) {
  const routes = [{
    method: 'GET', path: /^\/payroll$/, needs: 'payroll:read',
    handle: async () => ({ status: 200, body: { payroll: [{ name: 'A. Employee', salary: 98000 }, { name: 'B. Employee', salary: 104000 }] } }),
  }];
  return startResourceServer({ issuer, routes, quiet, scopesSupported: ['payroll:read'] });
}

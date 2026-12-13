// The server is the authority for both the admin role and every mutation.
// This module never accepts a role supplied by the user or stores credentials.
export function makeAdminService(client) {
  if (!client || typeof client.rpc !== 'function') throw new TypeError('Cliente indisponível');
  async function call(name, args = {}) {
    const { data, error } = await client.rpc(name, args);
    if (error) throw new Error(error.message || 'Não foi possível concluir a operação.');
    return data;
  }
  return Object.freeze({
    async isAdmin() {
      return (await call('training_is_admin')) === true;
    },
    async students() {
      const rows = await call('training_admin_students');
      if (!Array.isArray(rows)) throw new Error('Não foi possível carregar os alunos.');
      return rows;
    },
    async authorizeStudent(name, email) {
      const displayName = String(name ?? '').trim();
      const normalizedEmail = String(email ?? '').trim().toLowerCase();
      if (displayName.length < 2 || displayName.length > 80)
        throw new Error('Informe um nome entre 2 e 80 caracteres.');
      if (normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail))
        throw new Error('Informe um e-mail válido.');
      return call('training_admin_authorize_student', {
        p_name: displayName,
        p_email: normalizedEmail
      });
    }
  });
}


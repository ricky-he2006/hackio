// Tests stand in for Supabase Auth: a bearer token "test-<userId>" signs that user in.
export const testAuth = async token => typeof token === 'string' && token.startsWith('test-') ? token.slice(5) : null;
export const login = id => ({ token: `test-${id}` });

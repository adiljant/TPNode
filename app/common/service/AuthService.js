export class AuthService {
  static isAdmin(user) {
    if (!user) return false;
    const roles = user.roles || [];
    return roles.some((r) => r.name === 'admin');
  }
}

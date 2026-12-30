import AsyncStorage from '@react-native-async-storage/async-storage';

export interface UserProfile {
  id: string;
  email: string;
  role: 'personal' | 'fleet';
  name: string;
}

export interface AlertLog {
  id: string;
  driverId: string;
  timestamp: string;
  type: 'DROWSY' | 'CAUTION';
  location?: { latitude: number; longitude: number };
}

class DatabaseService {
  private USER_KEY = '@nonap_user_profile';
  private ALERTS_KEY = '@nonap_alerts';

  async login(email: string, role: 'personal' | 'fleet'): Promise<UserProfile> {
    const profile: UserProfile = {
      id: Math.random().toString(36).substr(2, 9),
      email,
      role,
      name: email.split('@')[0],
    };
    await AsyncStorage.setItem(this.USER_KEY, JSON.stringify(profile));
    return profile;
  }

  async getCurrentUser(): Promise<UserProfile | null> {
    const data = await AsyncStorage.getItem(this.USER_KEY);
    return data ? JSON.parse(data) : null;
  }

  async logAlert(alert: Omit<AlertLog, 'id' | 'timestamp'>): Promise<void> {
    const newAlert: AlertLog = {
      ...alert,
      id: Date.now().toString(),
      timestamp: new Date().toISOString(),
    };



    const existingAlerts = await this.getAlerts();
    await AsyncStorage.setItem(this.ALERTS_KEY, JSON.stringify([newAlert, ...existingAlerts.slice(0, 99)]));
  }

  async getAlerts(): Promise<AlertLog[]> {
    const data = await AsyncStorage.getItem(this.ALERTS_KEY);
    return data ? JSON.parse(data) : [];
  }

  async logout() {
    await AsyncStorage.removeItem(this.USER_KEY);
  }
}

export const db = new DatabaseService();

import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';

export interface DebtRecord {
  id: string;
  debtor_name: string;
  amount: number;
  created_at?: string;
  updated_at?: string;
}

export interface LocalName {
  id: string;
  name: string;
  created_at?: string;
}

export interface AppData {
  debt_records: DebtRecord[];
  local_names: LocalName[];
  metadata: {
    version: string;
    exported_at: string;
    total_records: number;
  };
}

class StorageService {
  private readonly DEBT_RECORDS_KEY = 'debt-manager-records';
  private readonly LOCAL_NAMES_KEY = 'debt-manager-local-names';
  private readonly BACKUP_PREFIX = 'debtflow-backup';
  
  // Check if running on native mobile platform
  private isNative(): boolean {
    return Capacitor.isNativePlatform();
  }

  // Enhanced localStorage with error handling and validation
  private async setLocalStorage(key: string, data: any): Promise<void> {
    try {
      const jsonData = JSON.stringify(data);
      if (typeof window !== 'undefined') {
        localStorage.setItem(key, jsonData);
      }
    } catch (error) {
      console.error(`Error saving to localStorage (${key}):`, error);
      throw new Error(`فشل في حفظ البيانات: ${error instanceof Error ? error.message : 'خطأ غير معروف'}`);
    }
  }

  private async getLocalStorage<T>(key: string): Promise<T | null> {
    try {
      if (typeof window === 'undefined') return null;
      const item = localStorage.getItem(key);
      return item ? JSON.parse(item) : null;
    } catch (error) {
      console.error(`Error reading from localStorage (${key}):`, error);
      return null;
    }
  }

  // Save debt records with automatic backup
  async saveDebtRecords(records: DebtRecord[]): Promise<void> {
    // Add timestamps
    const timestampedRecords = records.map(record => ({
      ...record,
      updated_at: new Date().toISOString()
    }));

    await this.setLocalStorage(this.DEBT_RECORDS_KEY, timestampedRecords);
    
    // Auto-backup on native platforms
    if (this.isNative()) {
      await this.createAutoBackup();
    }
  }

  // Load debt records with validation
  async loadDebtRecords(): Promise<DebtRecord[]> {
    try {
      const records = await this.getLocalStorage<DebtRecord[]>(this.DEBT_RECORDS_KEY);
      return this.validateDebtRecords(records || []);
    } catch (error) {
      console.error('Error loading debt records:', error);
      return [];
    }
  }

  // Save local names
  async saveLocalNames(names: LocalName[]): Promise<void> {
    const timestampedNames = names.map(name => ({
      ...name,
      created_at: name.created_at || new Date().toISOString()
    }));

    await this.setLocalStorage(this.LOCAL_NAMES_KEY, timestampedNames);
  }

  // Load local names
  async loadLocalNames(): Promise<LocalName[]> {
    try {
      const names = await this.getLocalStorage<LocalName[]>(this.LOCAL_NAMES_KEY);
      return this.validateLocalNames(names || []);
    } catch (error) {
      console.error('Error loading local names:', error);
      return [];
    }
  }

  // Data validation methods
  private validateDebtRecords(records: any[]): DebtRecord[] {
    return records.filter(record => {
      return (
        typeof record === 'object' &&
        typeof record.id === 'string' &&
        typeof record.debtor_name === 'string' &&
        typeof record.amount === 'number' &&
        record.debtor_name.trim() !== '' &&
        record.amount >= 0
      );
    });
  }

  private validateLocalNames(names: any[]): LocalName[] {
    return names.filter(name => {
      return (
        typeof name === 'object' &&
        typeof name.id === 'string' &&
        typeof name.name === 'string' &&
        name.name.trim() !== ''
      );
    });
  }

  // Export all data to JSON file
  async exportData(): Promise<AppData> {
    const debtRecords = await this.loadDebtRecords();
    const localNames = await this.loadLocalNames();

    const appData: AppData = {
      debt_records: debtRecords,
      local_names: localNames,
      metadata: {
        version: '1.0.0',
        exported_at: new Date().toISOString(),
        total_records: debtRecords.length
      }
    };

    return appData;
  }

  // Import data from JSON
  async importData(appData: AppData): Promise<{ success: boolean; message: string }> {
    try {
      // Validate imported data structure
      if (!appData || typeof appData !== 'object') {
        throw new Error('صيغة البيانات غير صحيحة');
      }

      if (!Array.isArray(appData.debt_records) || !Array.isArray(appData.local_names)) {
        throw new Error('البيانات المستوردة لا تحتوي على البنية المطلوبة');
      }

      // Validate and save debt records
      const validDebtRecords = this.validateDebtRecords(appData.debt_records);
      const validLocalNames = this.validateLocalNames(appData.local_names);

      await this.saveDebtRecords(validDebtRecords);
      await this.saveLocalNames(validLocalNames);

      const message = `تم استيراد ${validDebtRecords.length} سجل دين و ${validLocalNames.length} اسم محفوظ بنجاح`;
      return { success: true, message };

    } catch (error) {
      const message = `فشل في استيراد البيانات: ${error instanceof Error ? error.message : 'خطأ غير معروف'}`;
      return { success: false, message };
    }
  }

  // Create backup file (native mobile only)
  async createAutoBackup(): Promise<void> {
    if (!this.isNative()) return;

    try {
      const appData = await this.exportData();
      const backupFileName = `${this.BACKUP_PREFIX}-${new Date().toISOString().split('T')[0]}.json`;
      
      await Filesystem.writeFile({
        path: backupFileName,
        data: JSON.stringify(appData, null, 2),
        directory: Directory.Documents,
        encoding: Encoding.UTF8
      });

      console.log(`Auto backup created: ${backupFileName}`);
    } catch (error) {
      console.error('Error creating auto backup:', error);
    }
  }

  // Save backup to device (for mobile)
  async saveBackupToDevice(filename?: string): Promise<{ success: boolean; message: string; path?: string }> {
    try {
      const appData = await this.exportData();
      const backupData = JSON.stringify(appData, null, 2);

      if (this.isNative()) {
        // Save to device file system
        const fileName = filename || `debtflow-backup-${Date.now()}.json`;
        
        await Filesystem.writeFile({
          path: fileName,
          data: backupData,
          directory: Directory.Documents,
          encoding: Encoding.UTF8
        });

        return {
          success: true,
          message: `تم حفظ النسخة الاحتياطية في مجلد المستندات`,
          path: fileName
        };
      } else {
        // Web platform - trigger download
        const blob = new Blob([backupData], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename || `debtflow-backup-${Date.now()}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        return {
          success: true,
          message: 'تم تنزيل النسخة الاحتياطية'
        };
      }
    } catch (error) {
      return {
        success: false,
        message: `فشل في إنشاء النسخة الاحتياطية: ${error instanceof Error ? error.message : 'خطأ غير معروف'}`
      };
    }
  }

  // Load backup from device file
  async loadBackupFromDevice(fileContent: string): Promise<{ success: boolean; message: string }> {
    try {
      const appData = JSON.parse(fileContent);
      return await this.importData(appData);
    } catch (error) {
      return {
        success: false,
        message: `فشل في قراءة ملف النسخة الاحتياطية: ${error instanceof Error ? error.message : 'ملف تالف'}`
      };
    }
  }

  // Clear all data (with confirmation)
  async clearAllData(): Promise<void> {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(this.DEBT_RECORDS_KEY);
      localStorage.removeItem(this.LOCAL_NAMES_KEY);
    }
  }

  // Get storage info
  async getStorageInfo(): Promise<{
    totalRecords: number;
    totalNames: number;
    lastBackup?: string;
    isNative: boolean;
  }> {
    const debtRecords = await this.loadDebtRecords();
    const localNames = await this.loadLocalNames();

    return {
      totalRecords: debtRecords.length,
      totalNames: localNames.length,
      isNative: this.isNative()
    };
  }
}

// Export singleton instance
export const storageService = new StorageService();
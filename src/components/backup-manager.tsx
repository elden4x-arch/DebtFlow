"use client";

import { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { Download, Upload, Database, Smartphone, Monitor } from 'lucide-react';
import { storageService, AppData } from '@/lib/storage';
import { Capacitor } from '@capacitor/core';

interface BackupManagerProps {
  onDataImported: () => void;
}

export const BackupManager = ({ onDataImported }: BackupManagerProps) => {
  const { toast } = useToast();
  const [isBackupDialogOpen, setIsBackupDialogOpen] = useState(false);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [backupData, setBackupData] = useState<AppData | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const generateBackupPreview = async () => {
    try {
      const data = await storageService.exportData();
      setBackupData(data);
      setIsBackupDialogOpen(true);
    } catch (error) {
      toast({
        title: "خطأ",
        description: "فشل في إنشاء النسخة الاحتياطية",
        variant: "destructive",
      });
    }
  };

  const handleExportBackup = async () => {
    setIsExporting(true);
    try {
      const filename = `debtflow-backup-${new Date().toISOString().split('T')[0]}.json`;
      const result = await storageService.saveBackupToDevice(filename);
      
      if (result.success) {
        toast({
          title: "تم إنشاء النسخة الاحتياطية",
          description: result.message,
        });
        setIsBackupDialogOpen(false);
      }
    } catch (error) {
      toast({
        title: "فشل التصدير",
        description: "حدث خطأ أثناء التصدير",
        variant: "destructive",
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (e) => {
      setIsImporting(true);
      try {
        const content = e.target?.result as string;
        const result = await storageService.loadBackupFromDevice(content);
        
        if (result.success) {
          toast({
            title: "تم الاستيراد",
            description: result.message,
          });
          setIsImportDialogOpen(false);
          onDataImported();
        }
      } catch (error) {
        toast({
          title: "فشل الاستيراد",
          description: "ملف غير صحيح",
          variant: "destructive",
        });
      } finally {
        setIsImporting(false);
      }
    };
    reader.readAsText(file);
  };

  const isNative = Capacitor.isNativePlatform();

  return (
    <>
      <Card className="bg-white/80 dark:bg-gray-800/80 backdrop-blur-lg border-white/30 shadow-xl shadow-emerald-500/5 hover:shadow-emerald-500/10 transition-all duration-300">
        <CardHeader className="bg-gradient-to-r from-emerald-500/8 to-teal-500/8 rounded-t-lg">
          <CardTitle className="flex items-center gap-2">
            <div className="w-3 h-3 bg-gradient-to-r from-emerald-400 to-teal-400 rounded-full"></div>
            <Database className="h-5 w-5" />
            النسخ الاحتياطي
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-6 p-6">
          <Alert className="bg-gradient-to-r from-emerald-50 to-blue-50 dark:from-emerald-900/15 dark:to-blue-900/15 border-emerald-200/60 dark:border-emerald-700/40">
            <div className="flex items-center gap-3">
              {isNative ? 
                <Smartphone className="h-5 w-5 text-emerald-600 dark:text-emerald-400" /> : 
                <Monitor className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              }
              <AlertDescription className="text-sm font-medium text-emerald-700 dark:text-emerald-200">
                {isNative ? 'تطبيق محمول - حفظ محلي' : 'حفظ في الجهاز'}
              </AlertDescription>
            </div>
          </Alert>

          <div className="grid grid-cols-1 gap-4">
            <Button 
              onClick={generateBackupPreview} 
              className="w-full h-12 bg-gradient-to-r from-emerald-400 to-teal-400 hover:from-emerald-500 hover:to-teal-500 text-white shadow-md hover:shadow-lg transition-all duration-300 transform hover:scale-102 text-base font-semibold border-0"
            >
              <Download className="h-5 w-5 ml-3" />
              تصدير النسخة الاحتياطية
            </Button>
            
            <Button 
              onClick={() => setIsImportDialogOpen(true)} 
              variant="outline" 
              className="w-full h-12 border-2 border-blue-300/50 hover:border-blue-400 hover:bg-blue-400/8 text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-all duration-300 transform hover:scale-102 text-base font-semibold"
            >
              <Upload className="h-5 w-5 ml-3" />
              استيراد البيانات
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Backup Dialog */}
      <Dialog open={isBackupDialogOpen} onOpenChange={setIsBackupDialogOpen}>
        <DialogContent dir="rtl" className="sm:max-w-lg">
          <DialogHeader className="space-y-3">
            <DialogTitle className="text-xl">تصدير النسخة الاحتياطية</DialogTitle>
          </DialogHeader>
          {backupData && (
            <div className="space-y-6 py-4">
              <div className="grid grid-cols-2 gap-6 p-6 bg-gradient-to-br from-emerald-50 to-blue-50 dark:from-emerald-900/15 dark:to-blue-900/15 rounded-lg border border-emerald-200/60 dark:border-emerald-700/40">
                <div className="text-center">
                  <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{backupData.debt_records.length}</p>
                  <p className="text-sm text-emerald-600 dark:text-emerald-300">سجل دين</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold text-blue-600 dark:text-blue-400">{backupData.local_names.length}</p>
                  <p className="text-sm text-blue-600 dark:text-blue-300">اسم محفوظ</p>
                </div>
              </div>
            </div>
          )}
          <DialogFooter className="gap-3">
            <Button 
              onClick={() => setIsBackupDialogOpen(false)} 
              variant="outline" 
              className="h-11 px-6 border-2 border-gray-300 hover:border-gray-400 hover:bg-gray-50 dark:border-gray-600 dark:hover:border-gray-500 dark:hover:bg-gray-800 transition-all duration-200"
            >
              إلغاء
            </Button>
            <Button 
              onClick={handleExportBackup} 
              disabled={isExporting} 
              className="h-11 px-6 bg-gradient-to-r from-emerald-400 to-teal-400 hover:from-emerald-500 hover:to-teal-500 text-white shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200"
            >
              {isExporting ? "جاري التصدير..." : "تصدير"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Import Dialog */}
      <Dialog open={isImportDialogOpen} onOpenChange={setIsImportDialogOpen}>
        <DialogContent dir="rtl" className="sm:max-w-lg">
          <DialogHeader className="space-y-3">
            <DialogTitle className="text-xl">استيراد البيانات</DialogTitle>
          </DialogHeader>
          <div className="space-y-6 py-4">
            <Input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleFileSelect}
              disabled={isImporting}
              className="h-12 text-base border-2 border-blue-300/60 focus:border-blue-400 dark:border-blue-600/60 dark:focus:border-blue-400 transition-colors duration-200"
            />
            <Alert className="bg-gradient-to-r from-blue-50 to-green-50 dark:from-blue-900/15 dark:to-green-900/15 border-blue-200/60 dark:border-blue-700/40">
              <AlertDescription className="text-sm text-blue-700 dark:text-blue-200">
                اختر ملف JSON صالح يحتوي على بيانات التطبيق
              </AlertDescription>
            </Alert>
          </div>
          <DialogFooter className="gap-3">
            <Button 
              onClick={() => setIsImportDialogOpen(false)} 
              variant="outline" 
              className="h-11 px-6 border-2 border-gray-300 hover:border-gray-400 hover:bg-gray-50 dark:border-gray-600 dark:hover:border-gray-500 dark:hover:bg-gray-800 transition-all duration-200"
            >
              إلغاء
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};
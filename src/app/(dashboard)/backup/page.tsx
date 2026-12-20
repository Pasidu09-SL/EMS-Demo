'use client';

import PhotoWall from '@/components/landing/PhotoWall';
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../../lib/api-client';
import { useToast } from '../../../hooks/use-toast';
import { useConfirm } from '../../../hooks/use-confirm';
import { Database, Download, Loader2, FileJson, Server, ShieldCheck } from 'lucide-react';

export default function BackupPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [isDownloading, setIsDownloading] = useState(false);

  // Fetch db stats dynamically
  const { data: stats, isLoading: isStatsLoading } = useQuery({
    queryKey: ['system-stats'],
    queryFn: async () => {
      const response = await apiClient.get('/system/stats');
      return response.data?.data;
    },
  });

  const handleDownloadBackup = async () => {
    const confirmed = await confirm({
      title: 'Export System Database Backup?',
      message:
        'This will compile demo data, user records, marks, and audit logs into a local JSON file.',
      confirmText: 'Generate Backup',
      variant: 'primary',
    });
    if (!confirmed) return;

    setIsDownloading(true);
    try {
      const response = await apiClient.get('/system/backup', {
        responseType: 'blob',
      });

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `ems_backup_${timestamp}.json`);
      document.body.appendChild(link);
      link.click();
      link.parentNode?.removeChild(link);

      toast.success('Demo backup successfully generated and downloaded!');
    } catch {
      toast.error('Failed to generate demo backup.');
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="page-heading">
        <PhotoWall compact />
        <h1 className="text-3xl font-bold tracking-tight">System Backup Control</h1>
        <p className="text-muted-foreground mt-1.5 text-sm">
          Run and export demo records, configurations, and logs for archival backups.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Main Panel */}
        <div className="lg:col-span-2 bg-card/25 border border-border/80 p-8 rounded-3xl backdrop-blur-md space-y-6 shadow-xl relative overflow-hidden">
          <div className="absolute -top-[100%] -right-[30%] h-[200%] w-[50%] rounded-full bg-primary/10 blur-[100px]" />

          <div className="space-y-2 relative z-10">
            <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
              <Database className="h-5 w-5 text-primary" />
              Full System Data Export
            </h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Save the sample accounts, registrations, marks, attachments and activity log from this browser in one JSON file.
            </p>
          </div>

          <div className="border border-border/60 bg-secondary/10 p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest leading-none">
                Data Format
              </span>
              <h4 className="font-extrabold text-sm flex items-center gap-1.5 mt-1">
                <FileJson className="h-4 w-4 text-primary" />
                Standard JSON Format (.json)
              </h4>
              <p className="text-[10px] text-muted-foreground">
                Includes changes made in this browser.
              </p>
            </div>
            <button
              onClick={handleDownloadBackup}
              disabled={isDownloading}
              className="px-4 py-2.5 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary/95 transition text-xs flex items-center justify-center gap-2 shadow-lg shadow-primary/20 cursor-pointer disabled:opacity-50"
            >
              {isDownloading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating Backup...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  Download Backup File
                </>
              )}
            </button>
          </div>
        </div>

        {/* Database Stats Card */}
        <div className="lg:col-span-1 bg-card/25 border border-border/80 p-6 rounded-3xl backdrop-blur-md space-y-5 shadow-xl">
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <Server className="h-4.5 w-4.5 text-primary" />
            Demo storage
          </h3>

          <div className="space-y-4 text-xs font-medium">
            <div className="flex justify-between border-b border-border/60 pb-2.5">
              <span className="text-muted-foreground">Data storage:</span>
              <span className="text-foreground">This browser</span>
            </div>
            <div className="flex justify-between border-b border-border/60 pb-2.5">
              <span className="text-muted-foreground">Storage method:</span>
              <span className="text-foreground">Local storage</span>
            </div>
            <div className="flex justify-between border-b border-border/60 pb-2.5">
              <span className="text-muted-foreground">Data source:</span>
              <span className="text-foreground font-bold">Demo records</span>
            </div>
            <div className="flex justify-between border-b border-border/60 pb-2.5">
              <span className="text-muted-foreground">Audit Log Records:</span>
              <span className="text-foreground font-mono font-bold">
                {isStatsLoading ? '...' : stats?.totalLogs || 0}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted-foreground">Mode:</span>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/15 px-2.5 py-0.5 rounded-full">
                <ShieldCheck className="h-3.5 w-3.5" />
                LOCAL
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

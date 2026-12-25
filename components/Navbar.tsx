'use client';
import { useState, useEffect } from 'react';

type TabType = 'image' | 'video' | 'profile';

interface NavbarProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
}

const DOWNLOAD_URL = 'https://pan.baidu.com/s/1XJkWDyKBsqEoCsXOC15P3w?pwd=t28y';
const DOWNLOAD_CODE = 't28y';

export default function Navbar({ activeTab, onTabChange }: NavbarProps) {
  const [userId, setUserId] = useState('');
  const [points, setPoints] = useState(0);
  const [showDownload, setShowDownload] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!showDownload) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowDownload(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showDownload]);

  const copyDownloadInfo = async () => {
    try {
      await navigator.clipboard.writeText(`链接：${DOWNLOAD_URL}\n提取码：${DOWNLOAD_CODE}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  useEffect(() => {
    const id = localStorage.getItem('userId');
    if (id) {
      setUserId(id);
      
      // 只有当用户登录了才去请求积分
      fetch(`/api/balance?userId=${id}`)
        .then((res) => res.json())
        .then((data) => {
          if (data.points !== undefined) {
            setPoints(Number(data.points));
          }
        })
        .catch(() => {
          // 出错了也不报错，保持默认的0
        });
    }
  }, [activeTab]);

  const handleLogout = () => {
    localStorage.removeItem('userId');
    // 同时清掉服务端会话 cookie，否则 cookie 仍然有效
    fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    window.location.href = '/login';
  };

  return (
    <>
    <nav className="bg-white shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          <div className="flex items-center">
            <div className="flex items-center cursor-pointer" onClick={() => onTabChange('image')}>
              <div className="w-8 h-8 bg-yellow-500 rounded-lg flex items-center justify-center mr-2">
                <span className="text-white font-bold">A</span>
              </div>
              <span className="text-xl font-bold text-gray-900">AI Studio</span>
            </div>
            <div className="ml-10 flex items-center space-x-4">
              <button 
                onClick={() => onTabChange('image')}
                className={`text-sm transition-colors ${activeTab === 'image' ? 'text-yellow-600 font-medium' : 'text-gray-600 hover:text-gray-900'}`}
              >
                绘图
              </button>
              <button 
                onClick={() => onTabChange('video')}
                className={`text-sm transition-colors ${activeTab === 'video' ? 'text-yellow-600 font-medium' : 'text-gray-600 hover:text-gray-900'}`}
              >
                视频生成
              </button>
            </div>
          </div>
          <div className="flex items-center space-x-3 sm:space-x-4">
            <button
              onClick={() => setShowDownload(true)}
              className="whitespace-nowrap rounded-lg border border-yellow-500 px-2 py-2 text-xs font-medium text-yellow-600 transition-colors hover:bg-yellow-50 sm:px-3 sm:text-sm"
            >
              <span className="sm:hidden">下载PS插件</span>
              <span className="hidden sm:inline">下载桌面版PS插件</span>
            </button>
            {userId ? (
              <>
                <div className="flex items-center text-sm">
                  <span className="text-gray-600">积分：</span>
                  <span className="font-medium text-yellow-600 ml-1">
                    {points?.toFixed?.(2) || 0}
                  </span>
                </div>
                <button 
                  onClick={() => onTabChange('profile')}
                  className={`text-sm transition-colors ${activeTab === 'profile' ? 'text-yellow-600 font-medium' : 'text-gray-600 hover:text-gray-900'}`}
                >
                  个人中心
                </button>
                <button
                  onClick={handleLogout}
                  className="text-gray-600 hover:text-gray-900 text-sm"
                >
                  退出登录
                </button>
              </>
            ) : (
              <>
                <a href="/login" className="text-gray-600 hover:text-gray-900 text-sm">
                  登录
                </a>
                <a
                  href="/register"
                  className="bg-yellow-500 text-white px-4 py-2 rounded-lg text-sm hover:bg-yellow-600"
                >
                  注册
                </a>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
    {showDownload && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
        onClick={() => setShowDownload(false)}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="下载桌面版PS插件"
          className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl sm:p-6"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-gray-900">下载桌面版PS插件</h2>
              <p className="mt-1 text-sm text-gray-500">通过百度网盘获取桌面端与 Photoshop 插件</p>
            </div>
            <button
              onClick={() => setShowDownload(false)}
              aria-label="关闭"
              className="rounded-lg p-1 text-xl leading-none text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
            >
              ×
            </button>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
              <div className="mb-1 text-xs text-gray-500">下载链接</div>
              <a
                href={DOWNLOAD_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="break-all text-sm text-yellow-700 hover:underline"
              >
                {DOWNLOAD_URL}
              </a>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-yellow-200 bg-yellow-50 px-3 py-2.5">
              <span className="text-sm text-gray-600">提取码</span>
              <span className="font-mono text-lg font-bold tracking-widest text-yellow-700">
                {DOWNLOAD_CODE}
              </span>
            </div>
          </div>

          <div className="mt-5 flex gap-3">
            <button
              onClick={copyDownloadInfo}
              className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-50"
            >
              {copied ? '已复制' : '复制链接和提取码'}
            </button>
            <a
              href={DOWNLOAD_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 rounded-lg bg-yellow-500 px-3 py-2 text-center text-sm font-medium text-white transition-colors hover:bg-yellow-600"
            >
              打开百度网盘
            </a>
          </div>
        </div>
      </div>
    )}
    </>
  );
}

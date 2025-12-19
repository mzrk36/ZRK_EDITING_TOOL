
import React, { useRef } from 'react';

interface Props {
  title: string;
  accept: string;
  multiple?: boolean;
  onUpload: (files: File[]) => void;
  count: number;
}

const FileUploader: React.FC<Props> = ({ title, accept, multiple, onUpload, count }) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClick = () => inputRef.current?.click();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      onUpload(Array.from(e.target.files));
    }
  };

  return (
    <div 
      onClick={handleClick}
      className="glass-panel p-8 rounded-2xl flex flex-col items-center justify-center cursor-pointer hover:border-indigo-400 transition-colors group relative overflow-hidden h-64"
    >
      <input 
        type="file" 
        ref={inputRef} 
        accept={accept} 
        multiple={multiple} 
        className="hidden" 
        onChange={handleChange}
      />
      
      <div className="absolute top-0 right-0 p-4">
        {count > 0 && (
          <span className="bg-indigo-600 text-xs px-2 py-1 rounded-full font-bold">
            {count} {count === 1 ? 'file' : 'files'}
          </span>
        )}
      </div>

      <div className="w-16 h-16 rounded-full bg-slate-800 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
        <svg className="w-8 h-8 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
        </svg>
      </div>
      
      <h3 className="text-xl font-semibold mb-2">{title}</h3>
      <p className="text-slate-400 text-sm text-center">
        Click to upload {multiple ? 'multiple files' : 'a file'}
      </p>
    </div>
  );
};

export default FileUploader;

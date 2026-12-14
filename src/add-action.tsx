import type {ComponentPropsWithoutRef} from 'react';
import {Plus} from 'lucide-react';

export function AddAction({children, type='button', ...props}:ComponentPropsWithoutRef<'button'>){
  return <button {...props} type={type} className="btn register-action">
    <Plus aria-hidden="true" size={16} strokeWidth={2}/>{children}
  </button>;
}

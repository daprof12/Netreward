import React from 'react';
import LegalPage from '@/components/LegalPage';
import { TERMS } from '@/lib/legal';

export default function Terms() { return <LegalPage title="Terms of Service" parts={TERMS} />; }

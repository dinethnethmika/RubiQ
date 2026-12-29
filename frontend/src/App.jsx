import { useState } from 'react';
import HomePage from './pages/Homepage';
import ScannerPage from './pages/ScannerPage'; // Make sure this path is correct based on where you saved it!

function App() {
  const [currentPage, setCurrentPage] = useState('home');

  return (
    <>
      {/* Home Page Route */}
      {currentPage === 'home' && (
        <HomePage onNavigateToScanner={() => setCurrentPage('scanner')} />
      )}

      {/* Scanner Page Route */}
      {currentPage === 'scanner' && (
        <ScannerPage onBack={() => setCurrentPage('home')} />
      )}
    </>
  );
}

export default App;
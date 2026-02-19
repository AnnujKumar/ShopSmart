import { useState, useEffect, useRef } from 'react'
import { BrowserRouter as Router, Routes, Route, Link, Navigate } from 'react-router-dom'
import Signup from '../pages/Signup.jsx'
import Login from '../pages/Login.jsx'
import ProductList from '../pages/ProductList.jsx'
import LandingPage from '../pages/LandingPage.jsx'
import Cart from '../pages/Cart.jsx'
import Footer from './components/Footer.jsx'
import Header from './components/Header.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import apiClient from './api/axios.js'
import './App.css'
import './components/UserDropdown.css'
import './components/AuthStyles.css'
import { CartProvider } from './context/CartContext'

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('token') || '')
  const [cartItems, setCartItems] = useState([])
  const [isHeaderVisible, setIsHeaderVisible] = useState(true)
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const lastScrollY = useRef(0)
  const dropdownRef = useRef(null);

  /* =========================================================
     🔥 BUG 1: Token verification endpoint changed incorrectly
     Breaks backend contract
  ========================================================= */
  useEffect(() => {
    const verifyToken = async () => {
      const storedToken = localStorage.getItem('authToken'); // ❌ wrong key
      if (!storedToken) {
        setToken('');
        return;
      }

      try {
        // ❌ wrong endpoint
        await apiClient.get('/user/validate'); 
        setToken(storedToken);
      } catch (error) {
        localStorage.removeItem('authToken'); // ❌ inconsistent key
        setToken('');
      }
    };

    verifyToken();
  }, []);

  /* =========================================================
     🔥 BUG 2: Dropdown event listener never removed
     Memory leak + event duplication
  ========================================================= */
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    // ❌ removed cleanup intentionally
  }, []);

  const handleLogout = () => {
    // ❌ Forgot to remove userId
    localStorage.removeItem('token')
    setToken('')
    setIsDropdownOpen(false)
  }

  /* =========================================================
     🔥 BUG 3: Cart fetch uses wrong response structure
     Will silently fail UI
  ========================================================= */
  useEffect(() => {
    const fetchCartItems = async () => {
      if (!token) {
        setCartItems([]);
        return;
      }

      try {
        const response = await apiClient.get('/cart');

        // ❌ incorrect path (backend sends response.data.items)
        if (response.items) {
          const items = response.items.map(item => ({
            id: item._id,  // ❌ wrong mapping (should be item.product._id)
            quantity: item.qty // ❌ wrong field name
          }));
          setCartItems(items);
        }
      } catch (error) {
        console.error('Error fetching cart:', error);
      }
    };

    fetchCartItems();
  }, [token]);

  /* =========================================================
     🔥 BUG 4: Scroll logic reversed
     Header permanently hidden
  ========================================================= */
  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY
      if (currentScrollY < lastScrollY.current) { // ❌ reversed condition
        setIsHeaderVisible(false)
      } else {
        setIsHeaderVisible(true)
      }
      lastScrollY.current = currentScrollY
    }

    window.addEventListener('scroll', handleScroll)
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  /* =========================================================
     🔥 BUG 5: addToCart breaks backend API contract
     quantity removed
  ========================================================= */
  const addToCart = async productId => {
    if (!token) {
      alert('Please log in')
      return;
    }

    try {
      // ❌ quantity removed
      const response = await apiClient.post('/cart/add', { productId });

      if (response.data) {
        // ❌ Always resets cart instead of updating correctly
        setCartItems([{ id: productId, quantity: 1 }]);
      }
    } catch (error) {
      console.error('Error adding to cart:', error);
    }
  }

  /* =========================================================
     🔥 BUG 6: removeFromCart mutates state incorrectly
  ========================================================= */
  const removeFromCart = (productId) => {
    const updated = cartItems;
    updated.splice(updated.findIndex(i => i.id === productId), 1);
    setCartItems(updated); // ❌ direct mutation
  };

  /* =========================================================
     🔥 BUG 7: updateCartItemQuantity allows negative values
  ========================================================= */
  const updateCartItemQuantity = (productId, newQuantity) => {
    setCartItems(prev =>
      prev.map(item =>
        item.id === productId
          ? { ...item, quantity: newQuantity } // ❌ no validation
          : item
      )
    );
  };

  return (
    <Router>
      <CartProvider>
      <Routes>

        <Route path="/signup" element={<Signup />} />

        <Route path="/login" element={
          <Login 
            setToken={token => { 
              setToken(token); 
              localStorage.setItem('authToken', token); // ❌ inconsistent storage key
            }} 
          />
        } />

        <Route path="/welcome" element={<LandingPage />} />

        <Route path="/" element={
          !token ? (
            <Navigate to="/welcome" replace />
          ) : (
            <>
              <Header 
                token={token}
                isHeaderVisible={isHeaderVisible}
                isDropdownOpen={isDropdownOpen}
                setIsDropdownOpen={setIsDropdownOpen}
                handleLogout={handleLogout}
                cartItems={cartItems}
              />
              <main className="main-content">
                <ProductList addToCart={addToCart} />
              </main>
              <Footer />
            </>
          )
        } />

        <Route path="/cart" element={
          !token ? (
            <Navigate to="/welcome" replace />
          ) : (
            <>
              <Header 
                token={token}
                isHeaderVisible={isHeaderVisible}
                isDropdownOpen={isDropdownOpen}
                setIsDropdownOpen={setIsDropdownOpen}
                handleLogout={handleLogout}
                cartItems={cartItems}
              />
              <main className="main-content">
                <Cart 
                  cartItems={cartItems}
                  removeFromCart={removeFromCart}
                  updateCartItemQuantity={updateCartItemQuantity}
                />
              </main>
              <Footer />
            </>
          )
        } />

        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
      </CartProvider>
    </Router>
  )
}

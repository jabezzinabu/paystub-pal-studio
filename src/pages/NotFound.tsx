import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="field min-h-screen text-center">
      <h1>This page isn’t here</h1>
      <Link to="/" className="mt-6 text-lg font-bold underline underline-offset-4">Go to Paystub Buddy</Link>
    </div>
  );
};

export default NotFound;

import "./App.css";
import { Routes, Route } from "react-router-dom";
import LobbyScreen from "./screens/LobbyScreen";
import RoomScreen from "./screens/RoomScreen";
function App() {
  return (
    <>
      <div className="App">
        <Routes>
          <Route path="/" element={<LobbyScreen />} />
          <Route path="/room/:roomId" element={<RoomScreen />} />
        </Routes>
      </div>
    </>
  );
}

export default App;
